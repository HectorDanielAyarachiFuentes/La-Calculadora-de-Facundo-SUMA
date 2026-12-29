// js/theme.js

import { Elements } from './ui.js';
import { THEME_STORAGE_KEY } from './utils.js';
import { Icons } from './icons.js';

/**
 * Alterna entre el tema claro y oscuro.
 */
export function toggleTheme() {
    const isDarkMode = document.body.classList.toggle('dark-mode');
    try {
        localStorage.setItem(THEME_STORAGE_KEY, isDarkMode ? 'dark' : 'light');
    } catch {
        // Ignorar si localStorage no está disponible
    }
    updateThemeButton(isDarkMode);
}

/**
 * Actualiza el icono del botón de tema y la metaetiqueta theme-color.
 * @param {boolean} isDarkMode
 */
export function updateThemeButton(isDarkMode) {
    if (Elements.themeToggleBtn) {
        Elements.themeToggleBtn.innerHTML = isDarkMode ? Icons.sun : Icons.moon;
        Elements.themeToggleBtn.setAttribute('aria-label', isDarkMode ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    }
    const metaTheme = document.getElementById('theme-color-meta');
    if (metaTheme) {
        metaTheme.setAttribute('content', isDarkMode ? '#141a2e' : '#e11d48');
    }
}

/**
 * Aplica el tema inicial al cargar la página.
 */
export function applyInitialTheme() {
    let savedTheme = null;
    try {
        savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
        savedTheme = null;
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDarkMode = savedTheme ? savedTheme === 'dark' : prefersDark;

    document.body.classList.toggle('dark-mode', isDarkMode);
    updateThemeButton(isDarkMode);
}
