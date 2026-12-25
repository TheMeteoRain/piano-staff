// What an account takes from Google or Apple: the email, only if they have
// checked that it is the person's, and the name. Apple gives the name only
// the first time, or not at all.
local claims = std.extVar('claims');
local get(key) = if key in claims then claims[key] else '';
local checked = get('email') != '' && get('email_verified') == true;
local full = get('name');
local parts = std.join(' ', [p for p in [get('given_name'), get('family_name')] if p != '']);
local name = if full != '' then full
  else if parts != '' then parts
  else std.split(get('email'), '@')[0];
{
  identity: {
    traits: {
      [if checked then 'email']: std.asciiLower(claims.email),
      name: std.substr(name, 0, 64),
    },
  },
}
