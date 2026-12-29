module.exports = ({ config }) => {
  const expo = { ...config };
  if (process.env.SORA_WEB_APP === "1") {
    expo.experiments = { ...(expo.experiments ?? {}), baseUrl: "/app" };
  }
  return expo;
};
