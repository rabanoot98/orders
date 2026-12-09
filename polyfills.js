// Small stand-ins for browser features that older iPads lack (iOS 12 to 15.3).
// Plain old JavaScript on purpose: this file must run on every browser.
// Each one is added only when the browser does not already have it.
(function () {
  'use strict';

  // Array.prototype.at: iOS 15.4+
  if (!Array.prototype.at) {
    Object.defineProperty(Array.prototype, 'at', {
      configurable: true,
      writable: true,
      value: function (index) {
        var n = Math.trunc(index) || 0;
        if (n < 0) n += this.length;
        return n < 0 || n >= this.length ? undefined : this[n];
      },
    });
  }

  // replaceChildren: iOS 14+
  [Element.prototype, Document.prototype, DocumentFragment.prototype].forEach(function (proto) {
    if (proto.replaceChildren) return;
    Object.defineProperty(proto, 'replaceChildren', {
      configurable: true,
      writable: true,
      value: function () {
        while (this.lastChild) this.removeChild(this.lastChild);
        for (var i = 0; i < arguments.length; i++) {
          var node = arguments[i];
          this.appendChild(typeof node === 'string' ? document.createTextNode(node) : node);
        }
      },
    });
  });
})();
