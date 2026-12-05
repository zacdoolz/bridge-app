module.exports = function handler(req, res) {
  const configured = Boolean(process.env.VERCEL_TOKEN && process.env.VERCEL_TEAM_ID);
  return res.status(200).json({ configured });
};
