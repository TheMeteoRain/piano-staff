//go:build !sqlite

// Lets Kratos keep its data in Turso. Built without its `sqlite` tag, Kratos
// has the SQLite dialect but no driver for it; this file, put in the place of
// oryx/sqlcon/error_nosqlite.go, registers Turso's own driver under that
// name. The database is TURSO_URL with TURSO_TOKEN; DSN only picks the
// dialect (docker/kratos/Dockerfile).
package sqlcon

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"os"
	"strings"

	"github.com/pkg/errors"
	"github.com/tursodatabase/libsql-client-go/libsql"
)

func init() { sql.Register("sqlite3", tursoDriver{}) }

type tursoDriver struct{}

func (tursoDriver) Open(string) (driver.Conn, error) {
	connector, err := libsql.NewConnector(os.Getenv("TURSO_URL"), libsql.WithAuthToken(os.Getenv("TURSO_TOKEN")))
	if err != nil {
		return nil, err
	}
	conn, err := connector.Connect(context.Background())
	if err != nil {
		return nil, err
	}
	inner, ok := conn.(tursoInner)
	if !ok {
		return nil, errors.Errorf("%T lacks a method Kratos needs", conn)
	}
	return &tursoConn{tursoInner: inner}, nil
}

type tursoInner interface {
	driver.Conn
	driver.ConnPrepareContext
	driver.ExecerContext
	driver.QueryerContext
}

// Transactions and single writes take turns; reads don't. A database has one
// writer, and one that comes while another is busy would hold both up for
// 5 seconds. This process is the only one that uses the database.
var turn = make(chan struct{}, 1)

func takeTurn(ctx context.Context) error {
	select {
	case turn <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

type tursoConn struct {
	tursoInner
	inTx, broken bool
}

func (c *tursoConn) BeginTx(ctx context.Context, _ driver.TxOptions) (driver.Tx, error) {
	if err := takeTurn(ctx); err != nil {
		return nil, err
	}
	// takes the write lock now, not at the first write
	if _, err := c.tursoInner.ExecContext(ctx, "BEGIN IMMEDIATE", nil); err != nil {
		<-turn
		return nil, err
	}
	c.inTx = true
	return &tursoTx{c}, nil
}

func (c *tursoConn) ExecContext(ctx context.Context, query string, args []driver.NamedValue) (driver.Result, error) {
	if !c.inTx {
		if err := takeTurn(ctx); err != nil {
			return nil, err
		}
		defer func() { <-turn }()
	}
	return c.tursoInner.ExecContext(ctx, query, args)
}

// QueryContext also gets writes, as INSERT … RETURNING.
func (c *tursoConn) QueryContext(ctx context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	read := strings.HasPrefix(strings.ToUpper(strings.TrimSpace(query)), "SELECT")
	if !c.inTx && !read {
		if err := takeTurn(ctx); err != nil {
			return nil, err
		}
		defer func() { <-turn }()
	}
	return c.tursoInner.QueryContext(ctx, query, args)
}

// PrepareContext gives a statement that goes through the two above.
func (c *tursoConn) PrepareContext(ctx context.Context, query string) (driver.Stmt, error) {
	stmt, err := c.tursoInner.PrepareContext(ctx, query)
	if err != nil {
		return nil, err
	}
	return &tursoStmt{stmt, c, query}, nil
}

type tursoStmt struct {
	driver.Stmt
	conn  *tursoConn
	query string
}

func (s *tursoStmt) ExecContext(ctx context.Context, args []driver.NamedValue) (driver.Result, error) {
	return s.conn.ExecContext(ctx, s.query, args)
}

func (s *tursoStmt) QueryContext(ctx context.Context, args []driver.NamedValue) (driver.Rows, error) {
	return s.conn.QueryContext(ctx, s.query, args)
}

// IsValid keeps a connection whose transaction didn't end out of the pool.
func (c *tursoConn) IsValid() bool { return !c.broken }

type tursoTx struct{ conn *tursoConn }

func (t *tursoTx) end(how string) error {
	defer func() { <-turn }()
	_, err := t.conn.tursoInner.ExecContext(context.Background(), how, nil)
	t.conn.inTx = false
	if err != nil {
		t.conn.broken = true
	}
	return err
}

func (t *tursoTx) Commit() error   { return t.end("COMMIT") }
func (t *tursoTx) Rollback() error { return t.end("ROLLBACK") }

// handleSqlite turns the errors Kratos acts on into its own. Turso's driver
// gives the message only.
func handleSqlite(err error) error {
	is := func(text string) bool { return strings.Contains(err.Error(), text) }
	switch {
	case is("UNIQUE constraint failed"), is("PRIMARY KEY constraint failed"):
		return errors.WithStack(ErrUniqueViolation.WithWrap(err))
	case is("database is locked"), is("database table is locked"):
		return errors.WithStack(ErrConcurrentUpdate.WithWrap(err))
	case is("no such table"):
		return errors.WithStack(ErrNoSuchTable.WithWrap(err))
	case is("no such column"), is("has no column named"):
		return errors.WithStack(ErrNoSuchColumn.WithWrap(err))
	}
	return nil
}
