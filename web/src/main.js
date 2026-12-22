import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { listenInstall } from './lib/install.js';

listenInstall();

mount(App, { target: document.getElementById('app') });
