import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import { definePreview } from '@storybook/sveltekit';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '#lib/design/index.css';

export default definePreview({
	addons: [addonA11y(), addonDocs()],
	globalTypes: {
		theme: {
			description: 'Color theme',
			toolbar: { title: 'Theme', icon: 'mirror', items: ['light', 'dark'], dynamicTitle: true }
		}
	},
	initialGlobals: { theme: import.meta.env.STORY_THEME ?? 'light' },
	decorators: [
		(story, { globals }) => {
			document.documentElement.dataset.theme = globals.theme;
			return story();
		}
	],
	parameters: {
		a11y: { test: 'error' },
		viewport: {
			options: {
				mobile: {
					name: '모바일 390px',
					styles: { width: '390px', height: '800px' },
					type: 'mobile'
				}
			}
		},
		options: {
			storySort: { order: ['Tokens', 'Components', 'Examples'] }
		}
	}
});
