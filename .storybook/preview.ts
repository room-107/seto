import addonA11y from '@storybook/addon-a11y';
import addonDocs from '@storybook/addon-docs';
import { definePreview } from '@storybook/sveltekit';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '#lib/design/index.css';

export default definePreview({
	addons: [addonA11y(), addonDocs()],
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
