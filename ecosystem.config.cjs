module.exports = {
  apps: [
    {
      name: "multi_ai_bot",
      cwd: __dirname,
      script: "dist/bot.js",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
