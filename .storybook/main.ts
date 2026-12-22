import { defineMain } from '@storybook/sveltekit/node';

export default defineMain({
	stories: ['../src/**/*.stories.svelte'],
	addons: ['@storybook/addon-vitest', '@storybook/addon-a11y', '@storybook/addon-docs'],
	framework: '@storybook/sveltekit',
	core: { disableTelemetry: true }
});
