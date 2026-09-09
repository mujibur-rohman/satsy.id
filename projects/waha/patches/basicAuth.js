"use strict";
// Local compatibility patch for WAHA's BasicAuthFunction: include the realm
// required by RFC 7617 so browsers can present the authentication challenge.
// Keep the upstream express-basic-auth credential validation and exclusions.
const basicAuth = require("express-basic-auth");
exports.BasicAuthFunction = function BasicAuthFunction(username, password, exclude = []) {
  const authenticate = basicAuth({
    challenge: true,
    realm: "satsy-waha",
    users: { [String(username)]: String(password) },
  });
  return function authFunction(req, res, next) {
    if (exclude.some((url) => req.url.startsWith(url))) return next();
    return authenticate(req, res, next);
  };
};
