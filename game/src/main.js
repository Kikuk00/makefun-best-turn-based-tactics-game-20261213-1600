// EMBERWARD — boot. Static files only: no network, no build step.
// Shot scenes for screenshots: ?shot=cover|blast|boon|boss|title|victory&seed=7
import { createGame } from './game.js';

const canvas = document.getElementById('game');
window.__emberward = createGame(canvas);
