module.exports = function handler(req, res) {
  const configured = Boolean(process.env.VERCEL_TOKEN);
  return res.status(200).json({ configured });
};
