/**
 * A browser can take the WebGL context away, mostly on phones while the page is in the background. Shows the DOM version
 * of the page until it gives it back. Everything inside the canvas stays mounted: three.js uploads it again.
 */
export declare const ContextLoss: () => null;
