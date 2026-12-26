/* Standalone entry for /controller (the phone MIDI controller page). Mounts ONLY the controller,
   so it never loads the home page, Studio/Strudel engine or external font files — the build script
   inlines everything into one self-contained controller.html that needs zero extra requests. */
import './kit/tokens.css';
import './kit/base.css';
import { mount } from 'svelte';
import ControllerPage from './workspaces/controller/ControllerPage.svelte';

mount(ControllerPage, { target: document.getElementById('app')! });
