import '@angular/compiler';
import { Component, ElementRef, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { bindGallery, currentRoute, initialItems, listenRoute, updatedItems, visit } from './common.mjs';

class Gallery {
  items = signal(initialItems);
  host = inject(ElementRef).nativeElement;
  update() { this.items.set(updatedItems); }
  open() { this.binding.open(this.items()); }
  ngAfterViewInit() { this.binding = bindGallery(this.host.querySelector('[data-gallery]')); }
  ngOnDestroy() { this.binding.destroy(); }
}

Component({
  selector: 'qa-gallery',
  standalone: true,
  template: `
    <section data-gallery>
      <h2>Trail gallery</h2>
      <button type="button" (click)="update()">Change items</button>
      <button type="button" (click)="open()">Open from code</button>
      <ul>
        @for (item of items(); track item.id) {
          <li><a
            [attr.href]="'#detail-' + item.id"
            [attr.data-air-caption]="item.title"
            data-air-lightbox="trail" data-air-type="inline" data-air-mode="clone">{{item.title}}</a></li>
        }
      </ul>
      <div data-viewer-portal></div>
    </section>
  `,
})(Gallery);

class App {
  route = signal(currentRoute());
  unsubscribe = listenRoute(route => this.route.set(route));
  visit = visit;
  ngOnDestroy() { this.unsubscribe(); }
}

Component({
  selector: 'qa-root',
  standalone: true,
  imports: [Gallery],
  template: `
    <main>
      <button type="button" (click)="visit('gallery')">Gallery</button>
      <button type="button" (click)="visit('outside')">Outside</button>
      @if (route() === 'gallery') {
        <qa-gallery />
      } @else {
        <h2>Outside the gallery</h2>
      }
    </main>
  `,
})(App);

bootstrapApplication(App).catch(error => {
  queueMicrotask(() => { throw error; });
});
