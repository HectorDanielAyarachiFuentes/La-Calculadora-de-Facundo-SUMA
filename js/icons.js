// js/icons.js
// Biblioteca de íconos vectoriales SVG con estilo escolar y toque de circo.

export const Icons = {
    // Sol alegre (para cambiar a tema claro)
    sun: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" fill="#fbbf24" stroke="#d97706" stroke-width="1.8"/>
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" stroke="#f59e0b" stroke-width="2" stroke-linecap="round"/>
    </svg>`,

    // Luna con estrellita (para cambiar a tema oscuro)
    moon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
        <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z" fill="#a78bfa" stroke="#6d28d9" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M17 4l.7 1.8 1.8.7-1.8.7L17 9l-.7-1.8-1.8-.7 1.8-.7L17 4Z" fill="#fbbf24"/>
    </svg>`,

    // Pausa
    pause: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
        <rect x="6" y="4.5" width="4.2" height="15" rx="1.6" fill="currentColor"/>
        <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.6" fill="currentColor"/>
    </svg>`,

    // Reanudar / Play
    play: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
        <path d="M7.5 4.8c0-1 1.1-1.6 2-1.1l9.8 6.9c.8.5.8 1.7 0 2.2l-9.8 6.9c-.9.5-2-.1-2-1.1V4.8Z" fill="currentColor"/>
    </svg>`,

    // Megáfono / Parlante alegre (para el procedimiento)
    megaphone: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d="M4 10v4a1 1 0 0 0 1 1h2.4l5.6 3.5a.8.8 0 0 0 1.2-.7V6.2a.8.8 0 0 0-1.2-.7L7.4 9H5a1 1 0 0 0-1 1Z" fill="#f59e0b" stroke="#b45309" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M17.2 9.2a4 4 0 0 1 0 5.6M19.8 7a7.2 7.2 0 0 1 0 10" stroke="#e11d48" stroke-width="1.9" stroke-linecap="round"/>
    </svg>`,

    // Lápiz escolar (cargar/editar del historial)
    pencil: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
        <path d="M4 20h4l10.2-10.2a1.8 1.8 0 0 0 0-2.5l-1.5-1.5a1.8 1.8 0 0 0-2.5 0L4 16v4Z" fill="#fbbf24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
        <path d="M13 7l4 4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    </svg>`,

    // Equis redondeada (eliminar)
    close: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
        <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`,

    // Expandir panel
    expand: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
        <path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Contraer panel
    collapse: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
        <path d="M4 14h6v6M20 10h-6V4M14 10l6.5-6.5M10 14l-6.5 6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

    // Carpa pequeña de circo (marca)
    tent: `<svg viewBox="0 0 32 32" width="30" height="30" fill="none" aria-hidden="true">
        <path d="M16 4v5" stroke="#b45309" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M16 4l5.5 2L16 8V4Z" fill="#fbbf24"/>
        <path d="M4 26L16 9l12 17H4Z" fill="#fff7ed" stroke="#b91c1c" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M16 9l-5 17h10L16 9Z" fill="#e11d48"/>
        <path d="M12.5 26c0-3 1.6-5.2 3.5-5.2s3.5 2.2 3.5 5.2" fill="#1e293b"/>
        <path d="M3 26.5h26" stroke="#b91c1c" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="16" cy="14" r="1.6" fill="#fbbf24"/>
    </svg>`
};
