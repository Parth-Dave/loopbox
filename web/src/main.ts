/*! Loopbox is free software under the GNU Affero General Public License v3 (or later).
    Built on Strudel — Copyright (C) 2022–2025 Strudel contributors (https://codeberg.org/uzu/strudel),
    AGPL-3.0-or-later. Licence text: /LICENSE.txt. Source availability: Source code link in More and home footer. */
/* Entry point of the redesigned app. */
import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource/archivo/latin-400.css';
import '@fontsource/archivo/latin-500.css';
import '@fontsource/archivo/latin-700.css';
import '@fontsource/space-mono/latin-400.css';
import '@fontsource/space-mono/latin-700.css';
import './kit/tokens.css';
import './kit/base.css';

import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });

if (import.meta.env.DEV) void import('./dev/hook');
