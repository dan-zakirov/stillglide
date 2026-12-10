export function readGalleryHash(): string | undefined {
  if (!location.hash) return;
  try { return decodeURIComponent(location.hash.slice(1)); }
  catch { return; }
}

export function parseGalleryIndex(hash: string): { slug: string; index: number } | undefined {
  const match = /^(.+)-(\d+)$/.exec(hash);
  if (match) return { slug: match[1], index: Math.max(0, Number(match[2]) - 1) };
}

export class AirGalleryHistory {
  private readonly original: string;
  private readonly state: unknown;
  private pushed?: boolean;
  private readonly change: () => void;

  constructor(
    private readonly slug: string | undefined,
    private readonly slideSlugs: readonly (string | undefined)[],
    index: number, navigate: (index: number) => void, close: () => void,
  ) {
    const active = this.indexFor(readGalleryHash()) !== undefined;
    const original = new URL(location.href);
    if (active) original.hash = '';
    this.original = original.href;
    this.state = history.state;
    if (active) this.pushed = false;
    else this.update(index);
    this.change = () => {
      const current = this.indexFor(readGalleryHash());
      if (current !== undefined) navigate(current);
      else close();
    };
    addEventListener('hashchange', this.change);
  }

  indexFor(hash: string | undefined): number | undefined {
    if (!hash) return;
    const exact = this.slideSlugs.indexOf(hash);
    if (exact !== -1) return exact;
    const numbered = parseGalleryIndex(hash);
    if (numbered && numbered.slug === this.slug) return Math.min(numbered.index, Math.max(0, this.slideSlugs.length - 1));
  }

  update(index: number): void {
    const fragment = this.slideSlugs[index] || (this.slug && `${this.slug}-${index + 1}`);
    if (!fragment) return;
    const url = new URL(location.href);
    url.hash = encodeURIComponent(fragment);
    if (this.indexFor(readGalleryHash()) !== undefined) {
      history.replaceState(this.state, '', url);
    } else if (this.pushed === undefined) {
      history.pushState(this.state, '', url);
      this.pushed = true;
    }
  }

  destroy(back = true): void {
    removeEventListener('hashchange', this.change);
    if (this.indexFor(readGalleryHash()) === undefined) return;
    if (this.pushed && back) history.back();
    else history.replaceState(this.state, '', this.original);
  }
}
