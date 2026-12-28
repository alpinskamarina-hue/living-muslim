// A browser that translates the page (Chrome's Google Translate) swaps React's text nodes for its own <font> tags.
// The next time React moves or removes such a node the DOM throws NotFoundError, and the whole app goes blank
// (24.12.2026: a phone in Arabic from Morocco, nine times in 25 minutes). Here a node that is not where React left it
// is put at the end, or left alone, instead of throwing. A page nobody translated behaves as before.
// Known React issue: https://github.com/facebook/react/issues/11538
export function guardDom(): void {
  if (typeof Node !== 'function' || !Node.prototype) return;
  const remove = Node.prototype.removeChild;
  const insert = Node.prototype.insertBefore;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) return child;
    return remove.call(this, child) as T;
  };
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    return insert.call(this, node, ref && ref.parentNode !== this ? null : ref) as T;
  };
}
