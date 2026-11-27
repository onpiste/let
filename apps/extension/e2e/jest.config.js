module.exports = {
  testEnvironment: "node",
  testMatch: ["**/tests/**/*.test.js"],
  testTimeout: 60000, // 60 second timeout (e2e tests need more time)
  setupFilesAfterEnv: ["<rootDir>/jest.env.js"],
  globalTeardown: "<rootDir>/jest.teardown.js",
  verbose: true,
  maxWorkers: 1, // Run tests sequentially (shared browser)
  forceExit: false, // Let afterAll close browser properly
  modulePathIgnorePatterns: [
    "<rootDir>/../web/",
    "<rootDir>/../node_modules/",
    "<rootDir>/../dist/",
  ],
  watchPathIgnorePatterns: ["<rootDir>/../web/", "<rootDir>/../dist/"],
};
