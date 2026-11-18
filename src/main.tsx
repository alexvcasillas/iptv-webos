import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import './ui/theme.css';
import { render } from 'solid-js/web';
import { App } from './app';

render(() => <App />, document.getElementById('root')!);
