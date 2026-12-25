// The mail with the code, as Loops takes it: the email made there, and what
// goes in it (its text is docker/kratos/forgot-password.lmx).
function(ctx) {
  transactionalId: 'cmy2wyji410kz0kwv50dor3or',
  email: ctx.recipient,
  dataVariables: { code: ctx.template_data.recovery_code },
}
