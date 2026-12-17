import type { ModuleSlug } from './docs-routes';
import { escapeHtml } from './docs-shared';

type Row = readonly [names: string, value: string, description: string];
type Reference = {
  types: string;
  options: readonly Row[];
  methods: readonly Row[];
  events: readonly Row[];
  plugins: string;
  styles: string;
  cleanup: string;
};

const reference: Record<ModuleSlug, Reference> = {
  lightbox: {
    types: 'AirLightboxOptions, AirLightboxItem, AirImage, AirHtml, AirAjax, AirVideo, AirFrame, AirToolbarOptions, AirToolbarAction, AirLightboxLabels, AirLightboxAction, AirLightboxKeyboard, AirLightboxKeyAction, AirThumbnails, AirLightboxTransition, AirSlideEffect.',
    options: [
      ['startIndex|trigger|returnFocus', '0 · active element · trigger', 'Choose the initial item and anchor the opening animation. Supply a target or function for focus restoration, or set returnFocus to false.'],
      ['autoFocus|trapFocus', 'true', 'Focus the active content or viewer controls and keep keyboard focus within the viewer. Set autoFocus to false to leave focus on the opener until the next focus move.'],
      ['groupAttr|groupAll', 'data-air-lightbox · false', 'Bind links by their shared attribute, set groupAttr to false for individual items, or group all matches of the binding selector.'],
      ['transition|slideTransition', 'zoom · slide', 'Set the content effect for opening and closing and the effect between items. Use fade or none for the layer, or supply a transition function.'],
      ['animated', 'true unless transition is none', 'Set false to keep the backdrop and controls steady during opening and closing. Set true with transition: none to fade in the backdrop and controls while the content appears immediately.'],
  ['loop', 'true', 'Wrap the item list.'],
  ['dragToClose', 'true', 'Swipe vertically to close. In a scrollable dialog, start a new swipe down at the top or up at the bottom. Form controls keep their own gestures.'],
      ['caption|showCaptions', 'item caption · true', 'Supply fallback text or a function of the item, index, and viewer. A callback can return text, a DOM node, or false for that slide. Set showCaptions to false to hide all captions.'],
      ['backdrop', 'dark', 'Use dark for a translucent charcoal shade, blur to soften the page, or white for a clean, solid background. Use --air-blur for the blur radius, --air-control-color and --air-control-background for buttons, and --air-caption-color and --air-caption-background for captions.'],
    ['commonCaption', 'false', 'Captions follow their slides in the regular layout. Set true to use one caption above the thumbnail strip. The compact layout uses the shared caption automatically.'],
      ['parent|closeExisting', 'document.body · false', 'Specify a mount container or replace the active viewer instead of stacking another one.'],
      ['hideScrollbar', 'true', 'Keep the page scrollbar visible with false. When the viewer hides it, use --air-scrollbar-left and --air-scrollbar-right to keep fixed elements aligned. The scrollbar is restored after the last viewer closes.'],
      ['toolbar', 'auto', 'The toolbar appears automatically for galleries with photos. Enable it for any media with true or supply start, center, and end groups.'],
      ['thumbnails|minThumbnails|showThumbnails', 'filmstrip · 2 · true', 'Choose classic, filmstrip, or false for the thumbnail rail. The minimum counts items with a preview image. Set showThumbnails to false to start with the rail hidden and reveal it with the toolbar or T.'],
      ['closeButton', 'auto', 'Show Close above the content when the toolbar is off. Set true to show it alongside a toolbar Close. Set false to hide the content button. Include close in custom toolbar groups to add it explicitly.'],
      ['closeButtonPosition', 'outside', 'Place the close icon outside or inside inline, HTML and Ajax dialogs. The inside position reserves space above the content. Use --air-close-color to override the automatic contrast. This option leaves the toolbar and closeButton visibility unchanged.'],
      ['compact', 'up to 578 px on either axis', 'Set a boolean, a media query, or a function of the viewer to select the compact layout.'],
      ['width|height', 'automatic', 'Size images in pixels, use auto, or return either value from a callback that receives the viewer and the image item with its index. Callbacks run for preloaded images and run again on viewport resize. A complete viewer size takes precedence over a complete item size.'],
      ['item.width|item.height', 'automatic', 'Set dimensions in pixels on a media item. The viewer limits them to the available space. For HTML panels, these set maximum dimensions. An eligible same-origin iframe can fit its document when the item omits height.'],
      ['idle', '3500 ms', 'Fade the toolbar and arrows after inactivity in the regular layout. Pass false to disable the timer. In compact layout, tap the photograph to toggle the controls.'],
      ['hash|item.slug', 'unset', 'Supply a gallery slug for numbered frame links. Set item.slug or data-air-slide-slug to give an individual frame its own URL fragment. Set hash to false to disable URL state.'],
      ['labels', 'English', 'Override the labels used by controls and announcements.'],
      ['slideshow', '3000 ms · no autoplay', 'Configure interval, autoplay, and the toggle key (Space by default). Set false to disable slideshow. Timing starts after the current slide is available and settled. Playback waits during a swipe and stops when the photo is zoomed.'],
      ['slideshow.progressParent|slideshow.showProgress', 'Slideshow button or viewer · true', 'Pass a positioned element or a callback that returns one. Use null to show progress on the active slide or showProgress: false to hide the indicator.'],
      ['initialScale|mousePanning', '1 · false', 'Set the initial image scale or let the mouse position pan an enlarged photograph.'],
      ['initialSize', 'optional', 'Open the first photograph at fit, cover, original (full), or maximum zoom. Subsequent photos use initialScale.'],
      ['fullscreen', 'autoStart: false', 'Set autoStart to true to enter native fullscreen when a trigger opens the viewer with browser activation.'],
      ['contentClick|contentDblClick|backdropClick', 'mouse click zoom · touch double tap zoom · close', 'Use next, previous, close, or a Panzoom click action such as iterateZoom or toggleCover. A callback can handle the input or return an action. Pass false to disable the action.'],
      ['protectedImages', 'false', 'Suppress the context menu and download button for images. Override it per item with protected or on a link with data-air-protected.'],
      ['item.downloadSrc|item.downloadFilename', 'optional', 'Include download in the toolbar. Set the file URL and suggested filename on the item or use data-air-download-src and data-air-download-filename on its trigger. Images use their displayed source by default. Other media require a file URL. The browser and the server apply their normal download rules.'],
      ['keyboard', 'default shortcuts', 'Override individual key commands or supply a callback. Set a key to false to unset it or pass false to switch off viewer shortcuts. Tab follows the focus settings.'],
      ['wheel', 'zoom', 'Choose zoom, pan, slide, close, or false. A callback can choose how the stage responds to a wheel event. Scrolling over the thumbnail strip navigates.'],
      ['carousel|panzoom|sync|on', 'optional', 'Pass options to the nested modules, synchronize an external carousel, or subscribe before the viewer opens.'],
    ],
    methods: [
      ['bind|unbind|show|getInstance', 'static', 'Bind delegated triggers and get cleanup, release bindings, open data directly, or find the topmost viewer.'],
      ['fromNodes|fromSelector', 'static', 'Open a collection of elements in its given order or open all matches of a selector. Pass options directly or reuse a selector’s saved binding.'],
      ['getSlide|getCarousel|getPanzoom', 'instance', 'Read the active item or obtain the underlying track and zoom instance. Changes made through Panzoom update the viewer’s zoom control and gestures.'],
      ['focus|isTopmost', 'instance', 'Place focus in the active content or on Close. Only the topmost viewer handles keyboard commands and focus.'],
      ['isFullscreen|toggleFullscreen', 'instance', 'Read native fullscreen status or switch it from an activated control.'],
      ['isIdle|setIdle|endIdle|clearIdle|resetIdle|toggleIdle', 'instance', 'Read or control idle state. Pass true to setIdle for immediate activation. Clear stops the timer and reset starts it again.'],
      ['goTo|next|previous', 'instance', 'Select a zero-based item or step through the list.'],
      ['toggleThumbnails|toggleSlideshow', 'instance', 'Change the thumbnail rail or slideshow playback.'],
      ['close|destroy', 'instance', 'Request animated, cancelable close, or immediately release the instance and its resources.'],
    ],
    events: [
      ['init|attachPlugins|initLayout|initCarousel|ready', 'Event', 'Follow setup through viewer readiness. Subscribe in on to observe initialization, or use Carousel.ready when the active slide is available.'],
      ['opened', 'Event', 'The viewer has finished its opening transition.'],
      ['beforeChange|change|settle', 'AirCarouselChange; index on change and settle', 'Follow navigation from intent to settled frame. Cancel beforeChange to retain the current item.'],
      ['loading|loaded|error|reveal|done', 'AirLightboxSlideEventDetail', 'Observe a mounted slide starting to load, its outcome, and when its content can be customized and is shown. These events also report preloaded neighbors. Use current to distinguish the selected slide.'],
      ['load', 'AirLightboxSlideEventDetail', 'A successful slide becomes available as the selected slide, including when returning to a previously loaded slide.'],
      ['shouldClose', '{ item, index }', 'Cancelable request before the close animation.'],
      ['close|destroy', 'Event', 'Close runs with the dialog still visible. Destroy runs after its resources and layout have been released.'],
      ['slideshow', '{ playing }', 'Observe playback starting or pausing.'],
      ['startSlideshow|endSlideshow|setIdle|endIdle', 'Event', 'Follow the slideshow and idle states.'],
      ['click|keydown|wheel|resize', 'DOM event', 'The event detail contains the original input or window event. Prevent default on the native or viewer keydown or wheel event to cancel a viewer command.'],
      ['Carousel.*', 'Carousel event detail', 'Subscribe to a forwarded event by its Carousel-prefixed name.'],
      ['*', '{ name, detail, event }', 'Observe every emitted event and access the original event. Space-separated names in on share one callback.'],
    ],
    plugins: 'Toolbar, Thumbnails, and Slideshow are configured through the viewer options. Pass hash to keep a gallery in browser history. Item types support images, inline or generated HTML, Ajax fragments, native audio or video, iframes, PDF, maps, YouTube, and Vimeo. A button with data-air-close closes its own viewer. Inline HTML copies get distinct IDs and retain their label associations. Use captionHtml or data-air-caption-html for author-controlled markup. A caption callback can return text or a DOM node for each selected slide.',
    styles: 'Customize --air-shade, --air-ink, --air-edge, and --air-header on the viewer. Leave the input surfaces and focus styles available. Pass labels to translate the visible controls and their accessible names.',
    cleanup: 'Call the function returned by bind to remove delegated listeners. Call close() for normal dismissal and destroy() when tearing down a mounted view. Destroy only the instance owned by your view.',
  },
  carousel: {
    types: 'AirCarouselOptions, AirCarouselSlide, AirCarouselSlideInput, AirCarouselSlideData, AirCarouselPage, AirCarouselChange, AirCarouselMove, AirCarouselTransition, AirCarouselFrame.',
    options: [
      ['axis|direction', 'x · ltr', 'Select horizontal or vertical layout and right-to-left reading order.'],
      ['viewport|track|slides', 'generated or inferred', 'Supply your own viewport and track or let the module create them. Initialize from DOM children or slide data.'],
      ['initialPage|initialSlide', '0 · unset', 'Open on a page or on the page containing a particular slide.'],
      ['infinite|center|fill', 'true', 'Allow track repetition, center pages, and fill the trailing viewport when layout permits.'],
      ['slidesPerPage|adaptiveHeight|breakpoints', 'auto · false · unset', 'Measure slides or force a page size. Select height behavior and override settings with media queries.'],
      ['enabled|input|controls', 'true', 'Enable the track, pointer input, and built-in controls independently.'],
      ['preload|transition|friction|dragFree', '1 · fade · 0.12 · false', 'Choose the lazy loading window, transition, settling friction, and whether release snaps to a page.'],
      ['decelFriction', '0.12', 'Set deceleration for drag-free release. Increase towards 1 for a shorter coast. Positive values are clamped to 0.01–1.'],
      ['navigation|dots|autoplay|thumbnails|sync', 'navigation and dots', 'Enable, disable, or configure the controls and shared slide state.'],
      ['l10n|on', 'English · unset', 'Translate control labels or register subscribers before initialization.'],
    ],
    methods: [
      ['slideTo|slideBy|slideNext|slidePrev|slideToClosest', 'AirCarouselMove', 'Navigate by page, direction, or nearest position. Supply a transition or move immediately.'],
      ['getPageForSlide|getPageFromPosition|getProgress|getVisibleSlides', 'page or slide geometry', 'Translate slide and track positions or track progress and visibility.'],
      ['dragTo|cancelDrag|clearTransitions|setPageFromPosition', 'track input', 'Render an external drag, cancel it, clear effects, or reconcile the page to the current position.'],
      ['addSlide|appendSlide|prependSlide|removeSlide', 'slide data', 'Edit the sequence and recompute the active page.'],
      ['refresh|updateMetrics|setViewportHeight|reInit', 'geometry and configuration', 'Refresh layout and update the window or merge options into a running instance.'],
      ['connectPanzoom|sync|destroy', 'composition and cleanup', 'Forward Panzoom events, synchronize two tracks, or release generated DOM and listeners.'],
    ],
    events: [
      ['init|initPlugins|initLayout|initSlides|initCarousel|ready|refresh|destroy', 'undefined', 'Observe lifecycle and layout changes. Register in on to observe initialization.'],
      ['beforeChange|change|settle', 'AirCarouselChange', 'Follow a page change from cancelable intent to the resting position.'],
      ['beforeInitSlide|initSlide|selectSlide|unselectSlide|createSlide|removeSlide|destroySlide', 'AirCarouselSlide', 'Track slide creation, removal, and selection.'],
      ['load|loadError', '{ slide, element }', 'Observe lazy resources completing or failing.'],
      ['click|dragStart|dragEnd|afterTransform', 'pointer or position detail', 'Observe a click, drag, or track render.'],
      ['Panzoom.*', 'forwarded detail', 'Subscribe to connected Panzoom activity.'],
    ],
    plugins: 'Navigation supports custom previous and next templates. Dots can change density on long tracks. Autoplay accepts an interval, pause-on-hover and progress display. Thumbnails can be modern or classic. Sync links tracks while preserving the navigation source.',
    styles: 'Set --air-carousel-gap, --air-carousel-slide-size, and --air-carousel-height on the track container. Override an individual slide with --air-carousel-item-size. Use l10n for next, previous, page, play, pause, and thumbnail labels.',
    cleanup: 'Call destroy() when the track leaves the page. Store the cleanup returned by sync() or connectPanzoom() if the relationship will end before either component is removed.',
  },
  panzoom: {
    types: 'AirPanzoomOptions, AirPanzoomState, AirPanzoomMetrics, AirPanzoomPoint, AirPanzoomBounds, AirPanzoomAction, AirPanzoomZoomLevel, AirPanzoomEventMap, AirPanzoomPlugin, AirPanzoomToolbarOptions, AirPanzoomToolbarItem.',
    options: [
      ['content|fit|width|height', 'inferred · contain · auto', 'Supply a transformable node and optional dimensions. Choose external fit to leave sizing to your layout.'],
      ['input|observe|keyboard', 'true', 'Control pointer input, size observation, and keyboard support.'],
      ['minScale|maxScale|zoom', '1 · 2 · true', 'Limit scale and enable zoom actions. Maximum scale accounts for the natural image dimensions.'],
      ['friction|dragFriction|dragMinThreshold|maxVelocity', '0.25 · 0.35 · 3 · 75', 'Tune animation, active drag, the drag threshold, and the velocity cap.'],
      ['decelFriction', '0.05', 'Increase deceleration toward 1 to shorten the coast after releasing a drag. Positive values are clamped to 0.01–1. Use 0 for no coasting.'],
      ['bounce|rubberband|bounds|infinite|lockAxis', 'true · true · auto · false · false', 'Control response to edges, axes without constraints, and axis locking. Supply a function for custom limits.'],
      ['panOnlyZoomed|panMode|mouseMoveFactor|mouseMoveFriction', 'auto · drag · 1 · 0.12', 'Choose whether panning starts at fit scale and how the mouse steers the surface.'],
      ['touch|drag|pinchToZoom|wheel|wheelLimit', 'true · true · true · zoom · 7', 'Enable individual input modes and choose zoom, pan, or false for the wheel.'],
      ['click|dblClick', 'toggleZoom · false', 'Assign actions to click and double click.'],
      ['transformParent|spinner|classes', 'false · true · defaults', 'Transform a parent when needed and configure loading and state classes.'],
      ['toolbar|pins|l10n|plugins|on', 'optional', 'Register built-in controls, pin positioning, labels, custom plugins, and typed event handlers.'],
    ],
    methods: [
      ['getMetrics|getMatrix|getBounds|origin|contentToViewport|viewportToContent', 'geometry', 'Read measured dimensions, transform matrices and bounds, or translate coordinates.'],
      ['setTransform|panTo|applyChange|perform', 'transforms', 'Set the state, animate an absolute position, apply relative changes, or perform a named control action.'],
      ['zoomTo|zoomIn|zoomOut|zoomToFit|zoomToFull|zoomToCover|zoomToMax|iterateZoom', 'levels', 'Move to fit, full, cover, max, next, or a numeric scale. Provide focal point options where needed.'],
      ['toggleZoom|toggleCover|toggleMax|fitX|fitY', 'scale shortcuts', 'Toggle a zoom level or fill one dimension with the content.'],
      ['rotateCW|rotateCCW|flipX|flipY|reset|toggleFS', 'view actions', 'Reorient the view, restore its starting transform, or toggle fullscreen.'],
      ['actionAvailable|canZoomIn|canZoomOut|limitScale|limit', 'availability and bounds', 'Inspect supported actions or constrain an intended scale or transform.'],
      ['refresh|updateMetrics|settle|stop|destroy', 'lifecycle', 'Measure again, settle motion, stop at current or target state, or release the viewport.'],
      ['on|off|emit', 'AirPanzoomEventMap', 'Subscribe, unsubscribe, or dispatch a typed event. The wildcard listener also receives the event name.'],
    ],
    events: [
      ['init|beforeLoad|ready|enterFS|exitFS|destroy', 'undefined', 'Observe initialization, readiness, fullscreen, and disposal.'],
      ['afterLoad|error', 'Event | undefined', 'Observe image resource completion or failure.'],
      ['click|dblClick|mouseMove|wheel|touchStart|touchMove|touchEnd', 'native input event', 'Observe pointer, mouse, and wheel input.'],
      ['refresh', 'AirPanzoomMetrics', 'Read metrics after a geometry update.'],
      ['decel', 'AirPanzoomPoint', 'Read deceleration velocity.'],
      ['startAnimation|endAnimation|beforeTransform|afterTransform', 'AirPanzoomState', 'Observe animation and applied transforms.'],
    ],
    plugins: 'AirPanzoomToolbar accepts named controls or objects with a label, icon, and callback. AirPanzoomPins maintains coordinates from data-x and data-y on elements selected by data-air-panzoom-pin.',
    styles: 'Customize --air-panzoom-caption-background, --air-panzoom-caption-color, and --air-panzoom-button-color. Provide l10n for built-in control actions and describe the surface with a visible caption or accessible name.',
    cleanup: 'Call destroy() before removing or replacing the viewport. Plugin setup may return a cleanup function. Remove any external listeners and controls your integration owns.',
  },
};

export function referenceFor(slug: ModuleSlug): Reference {
  return reference[slug];
}

export function apiTable(rows: readonly Row[], label: string): string {
  const prefix = label === 'Options' ? '' : `${label.toLowerCase()}-`;
  const anchor = (name: string) => prefix ? `${prefix}${name}` : name === 'plugins' ? 'option-plugins' : name;
  const detail = label === 'Options' ? 'Default' : 'Scope or detail';
  return `<div class="table-wrap" tabindex="0" role="region" aria-label="${label}"><table>
    <thead><tr><th scope="col">Name</th><th scope="col">${detail}</th><th scope="col">Behavior</th></tr></thead>
    <tbody>${rows.map(([names, value, description]) => `<tr><th scope="row">${names.split('|').map(name => `<a class="option-name" id="${anchor(name)}" href="#${anchor(name)}"><code>${escapeHtml(name)}</code></a>`).join('')}</th><td><span class="column-label" aria-hidden="true">${detail}</span>${escapeHtml(value)}</td><td>${escapeHtml(description)}</td></tr>`).join('')}</tbody>
  </table></div>`;
}
