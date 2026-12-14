/* Public links are optional for local builds and independent deployments. */

export const learnOpen: boolean = __LEARN_OPEN__;

function httpsLink(url?: string): string {
  if (!url || !URL.canParse(url)) return '';
  const link = new URL(url);
  return link.protocol === 'https:' && !link.username && !link.password ? link.href : '';
}
export const sourceUrl = httpsLink(import.meta.env.VITE_SOURCE_URL) || 'https://github.com/Parth-Dave/loopbox';
export const discordUrl = httpsLink(import.meta.env.VITE_DISCORD_URL);
export const contactEmail: string = import.meta.env.VITE_CONTACT_EMAIL ?? '';

/** This build's number (minutes since 2020), saved with My songs so an older open tab knows to reload. */
export const appBuild: number = __APP_BUILD__;
