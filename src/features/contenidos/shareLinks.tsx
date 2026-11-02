// Enlaces para compartir una nota o una actualización de cobertura, y sus iconos (redes sociales).
// Lo usan las coberturas en vivo y el elemento “Redes sociales” de las plantillas de nota.
export const SHARE_TARGETS = ['whatsapp', 'facebook', 'x', 'telegram'] as const
export type ShareTarget = (typeof SHARE_TARGETS)[number]

/** Nombre de cada red para el título y la etiqueta accesible del botón. */
export const SHARE_LABELS: Record<ShareTarget, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  x: 'X',
  telegram: 'Telegram',
}

/** Direcciones de cada red para compartir una página con su título. */
export function shareUrls(url: string, title: string) {
  const text = title.trim()
  return {
    x: `https://x.com/intent/tweet?url=${encodeURIComponent(url)}${text ? `&text=${encodeURIComponent(text)}` : ''}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text ? `${text} ${url}` : url)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}${text ? `&text=${encodeURIComponent(text)}` : ''}`,
  }
}

/** Icono de una red (hereda el color con `currentColor`). */
export function ShareIcon({ target, className = 'size-3.5' }: { target: ShareTarget; className?: string }) {
  const cls = `${className} fill-current`
  switch (target) {
    case 'x':
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cls}>
          <path d="M18.244 2H21l-6.02 6.88L22 22h-5.49l-4.3-7.94L5.26 22H2.5l6.44-7.36L2 2h5.63l3.89 7.28L18.244 2Zm-.96 18h1.53L6.8 3.9H5.16L17.285 20Z" />
        </svg>
      )
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cls}>
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.6 1.6-1.6H17V4.8c-.3 0-.9-.1-2-.1-2 0-3.5 1.2-3.5 3.6V11H9v3h2.5v8h2Z" />
        </svg>
      )
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cls}>
          <path d="M12 2a10 10 0 0 0-8.66 15l-1.18 4.3 4.41-1.15A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.07-1.1l-.3-.18-2.62.68.7-2.55-.2-.31A8 8 0 1 1 12 20Zm4.4-5.85c-.24-.12-1.43-.7-1.65-.77-.22-.08-.38-.12-.54.11-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1-.37-1.9-1.17-.7-.62-1.16-1.38-1.3-1.62-.14-.24-.01-.37.1-.49.1-.1.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.31-.74-1.79-.2-.48-.4-.41-.54-.42h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32.98 2.48.12.16 1.69 2.58 4.09 3.61.57.24 1.01.38 1.36.48.57.18 1.09.15 1.5.09.46-.07 1.43-.58 1.63-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z" />
        </svg>
      )
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" aria-hidden className={cls}>
          <path d="M21.5 4.5 18.3 19c-.24 1.03-.88 1.28-1.79.8l-4.95-3.64-2.39 2.3c-.27.27-.49.49-1 .49l.36-5.08 9.25-8.36c.4-.36-.09-.57-.62-.2L5.7 12.45 1 10.98c-1.02-.32-1.04-1.02.21-1.5L19.6 2.4c.85-.31 1.59.2 1.9 2.1Z" />
        </svg>
      )
  }
}
