const appJson = require("./app.json");

module.exports = () => {
  const expo = { ...appJson.expo };
  if (process.env.SORA_WEB_APP === "1") {
    expo.experiments = { ...(expo.experiments ?? {}), baseUrl: "/app" };
  } else if (expo.experiments) {
    const { baseUrl, ...rest } = expo.experiments;
    expo.experiments = rest;
  }
  return { expo };
};
