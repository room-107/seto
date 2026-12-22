import Content from './Content.svelte';
import Footer from './Footer.svelte';
import Header from './Header.svelte';
import Root from './Root.svelte';
import Title from './Title.svelte';

/** `<Dialog.Root>` 안에 `<Dialog.Header>`, `<Dialog.Content>`, `<Dialog.Footer>`를 조합해 쓴다. */
export const Dialog = { Root, Header, Title, Content, Footer };
