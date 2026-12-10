module.exports = {
	testEnvironment: "jsdom",
	testMatch: ["<rootDir>/src/**/*.test.[jt]s?(x)"],
	transform: {
		"^.+\\.[tj]sx?$": [
			"babel-jest",
			{
				presets: [
					["@babel/preset-env", { targets: { node: "current" } }],
					["@babel/preset-react", { runtime: "automatic" }],
					"@babel/preset-typescript"
				]
			}
		]
	},
	setupFilesAfterEnv: ["<rootDir>/src/test/setup.ts"],
	clearMocks: true
};
