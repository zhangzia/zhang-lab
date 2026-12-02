(() => {
  'use strict';

  const endpoint = 'https://zhangzia.goatcounter.com/count';
  const scriptUrl = 'https://gc.zgo.at/count.js';

  if (document.querySelector('script[data-goatcounter]')) {
    return;
  }

  const script = document.createElement('script');
  script.dataset.goatcounter = endpoint;
  script.src = scriptUrl;
  script.async = true;
  document.head.appendChild(script);
})();
