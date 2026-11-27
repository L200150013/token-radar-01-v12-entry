// Token Radar, radar-2: renders the ranked board, a filterable table, a per-protocol detail
// view with the model's own breakdown, and the live-token view. The page reads window.RADAR
// from ../data.js, written by main.ts from the same board the gate reads.
//
// The model below is the page's own copy of lib/model.ts: the same constants, the same four
// steps (base, size taper, asymmetric growth, maturity). A test loads this file and checks the
// copy against board.json row by row, so the screenshots and the code never disagree.

var DATA = window.RADAR;

/** The radar-2 constants: the same numbers lib/model.ts scores with. */
var MODEL = {
  base_multiple: 0.25,
  taper_floor_usd: 50000000,
  taper_exponent: 0.15,
  growth_floor: -60,
  growth_cap: 120,
  growth_momentum_at: 20,
  growth_up_weight: 0.5,
  growth_down_weight: 0.8,
  growth_bonus_base: 0.1,
  growth_bonus_weight: 0.4,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365
};

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
function ageDays(asOf, listedAt) {
  if (listedAt === null || listedAt === undefined) return null;
  var a = Date.parse(asOf + 'T00:00:00Z');
  var b = Date.parse(listedAt + 'T00:00:00Z');
  if (!isFinite(a) || !isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / 86400000));
}

/** The size taper: 1 at or below the floor, bending down as TVL grows past it. */
function sizeTaper(tvlUsd) {
  if (tvlUsd <= MODEL.taper_floor_usd) return 1;
  return Math.pow(MODEL.taper_floor_usd / tvlUsd, MODEL.taper_exponent);
}

/** The growth multiplier: declines cost more than equal gains pay; past +20% earns a momentum tier. */
function growthMultiplier(change7d) {
  var raw = typeof change7d === 'number' && isFinite(change7d) ? change7d : 0;
  var growthPct = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, raw));
  var mult;
  if (growthPct < 0) mult = 1 + (growthPct / 100) * MODEL.growth_down_weight;
  else if (growthPct < MODEL.growth_momentum_at) mult = 1 + (growthPct / 100) * MODEL.growth_up_weight;
  else mult = 1 + MODEL.growth_bonus_base + ((growthPct - MODEL.growth_momentum_at) / 100) * MODEL.growth_bonus_weight;
  return { growthPct: growthPct, mult: mult };
}

/** The maturity multiplier: longer with no token, more pent-up launch value, capped at three years. */
function maturityMultiplier(age) {
  var ageForModel = age === null || age === undefined ? MODEL.unknown_age_days : age;
  return MODEL.maturity_floor + (Math.min(Math.max(ageForModel, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
}

/** The implied value one row gets: base x taper x growth x maturity, rounded, at least $1. */
function impliedOf(row) {
  var age = row.age_days === undefined ? ageDays(DATA.as_of, row.listed_at) : row.age_days;
  var base = row.tvl_usd * MODEL.base_multiple;
  var taper = sizeTaper(row.tvl_usd);
  var growth = growthMultiplier(row.change_7d);
  var maturity = maturityMultiplier(age);
  return Math.max(1, Math.round(base * taper * growth.mult * maturity));
}

/** What one transaction costs on a chain, in the words a farmer budgets with. */
function gasFor(chain) {
  var c = String(chain || '').toLowerCase();
  if (c === 'ethereum') return 'about $8 to $15 of gas per transaction';
  if (c === 'solana') return 'about $0.01 of gas per transaction';
  if (c === 'bitcoin') return 'about $2 to $5 of gas per transaction';
  if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'polygon' || c === 'bsc' || c === 'bnb' || c === 'avalanche' || c === 'linea' || c === 'scroll' || c === 'zksync' || c === 'blast' || c === 'mode' || c === 'mantle') return 'about $0.50 to $2 of gas per transaction';
  return 'about $1 to $4 of gas per transaction';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(tvlUsd) {
  if (tvlUsd >= 5000000000) return 250;
  if (tvlUsd >= 1000000000) return 150;
  if (tvlUsd >= 100000000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age) {
  if (age === null || age === undefined) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(row, capital, chain) {
  var c = String(row.category || '').toLowerCase();
  var name = row.name;
  if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and borrow a small amount against it to show both sides of the market.';
  if (c.indexOf('dex') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and make one swap through it each week.';
  if (c.indexOf('yield') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + "'s highest-TVL vault on " + chain + ' and keep the receipt token.';
  if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app the same week.';
  if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt token in the same wallet.';
  if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position, then close it within the week.';
  if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one small market position on ' + name + ', then settle it before the market closes.';
  if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares for the full hold period.';
  if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it in the wallet.';
  if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it for the full period.';
  if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active for the full period.';
  if (c.indexOf('options') >= 0 || c.indexOf('synthetic') >= 0) return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and open one small position to register activity.';
  return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open for the full period.';
}

/** A protocol's farm plan: seven steps, each an action with a cost and a time. */
function farmSteps(row) {
  var chain = row.chains && row.chains.length > 0 ? row.chains[0] : 'its main chain';
  var capital = capitalFor(row.tvl_usd);
  var age = row.age_days === undefined ? ageDays(DATA.as_of, row.listed_at) : row.age_days;
  var hold = holdDaysFor(age);
  var gas = gasFor(chain);
  var action = actionFor(row, capital, chain);
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
    { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote, and keep the gas receipts.', cost: gas + ' a week', time: '10 minutes a week' },
    { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
    { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: "Check the position once a week: if the protocol's TVL falls for two weeks in a row, shrink the position instead of adding to it.", cost: 'nothing but the check', time: '5 minutes a week' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
  ];
}

/** A step as one string: its action, then its cost and time. */
function stepText(step) {
  var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
  if (s.length > 600) s = s.slice(0, 596) + '...';
  if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
  return s;
}

// ---------------------------------------------------------------- rendering

(function () {
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  function fmtUsd(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + Math.round(n);
  }

  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n >= 0 ? '+' : '') + n.toFixed(1) + '%';
  }

  function fmtAge(days) {
    if (days === null || days === undefined) return '—';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'class') node.className = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    if (children !== undefined && children !== null) {
      if (!Array.isArray(children)) children = [children];
      children.forEach(function (c) { if (c !== null && c !== undefined) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    }
    return node;
  }

  function readHash() {
    var h = (window.location.hash || '').replace(/^#/, '');
    var out = {};
    h.split('&').forEach(function (part) {
      var kv = part.split('=');
      if (kv.length === 2) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1]);
    });
    if (out.q !== undefined) state.q = out.q;
    if (out.category !== undefined) state.category = out.category;
    if (out.tab !== undefined) state.tab = out.tab;
    if (out.slug !== undefined) state.selected = out.slug;
  }

  function writeHash() {
    var parts = [];
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.category !== 'all') parts.push('category=' + encodeURIComponent(state.category));
    if (state.tab !== 'pre-token') parts.push('tab=' + state.tab);
    if (state.selected) parts.push('slug=' + encodeURIComponent(state.selected));
    var next = parts.length > 0 ? '#' + parts.join('&') : '#';
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }

  /** The chains a row shows in the table: the first three, then how many more. */
  function chainsShort(r) {
    var chains = r.chains || [];
    if (chains.length === 0) return 'no chain listed';
    if (chains.length <= 3) return chains.join(', ');
    return chains.slice(0, 3).join(', ') + ' +' + (chains.length - 3) + ' more';
  }

  function rows() {
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0 && (r.category || '').toLowerCase().indexOf(q) < 0) return false;
      }
      return true;
    });
  }

  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var d = 0;
      if (key === 'rank') d = a.rank - b.rank;
      else if (key === 'name') d = a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      else if (key === 'tvl') d = a.tvl_usd - b.tvl_usd;
      else if (key === 'growth') d = (a.change_7d || 0) - (b.change_7d || 0);
      else if (key === 'age') d = (a.age_days || 0) - (b.age_days || 0);
      else d = a.implied_value_usd - b.implied_value_usd;
      if (d === 0) d = a.rank - b.rank;
      return d * state.dir;
    });
  }

  function badgeFor(r) {
    if (r.watch) return el('span', { class: 'badge watch', text: 'Watchlist' });
    if (typeof r.change_7d === 'number' && r.change_7d >= 20) return el('span', { class: 'badge rising', text: 'Rising' });
    return null;
  }

  function header() {
    return el('header', { class: 'top' }, [
      el('div', { class: 'brand' }, [
        el('span', { class: 'mark', 'aria-hidden': 'true' }),
        el('span', { class: 'brand-name', text: 'TOKEN RADAR · ' + DATA.model_version.toUpperCase() })
      ]),
      el('div', { class: 'top-meta' }, [
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'Watchlist floor ' + fmtUsd(DATA.floor_usd) }),
        el('span', { text: 'Source: DefiLlama protocols' })
      ])
    ]);
  }

  function lede() {
    var top = DATA.rows[0];
    return el('div', { class: 'lede' }, [
      el('div', {}, [
        el('h1', { text: 'Which pre-token protocol is worth farming next?' }),
        el('p', { text: 'Every protocol in the snapshot that records no token, ranked by what its launch would be worth if its record stayed as it is. The board is the watchlist plus every other rankable pre-token protocol the snapshot carries — no names are ever special-cased.' })
      ]),
      el('div', { class: 'facts' }, [
        el('div', { class: 'fact' }, [el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })]),
        el('div', { class: 'fact' }, [el('span', { text: 'Board rows' }), el('b', { text: String(DATA.board_size) + ' (' + DATA.early_size + ' early)' })]),
        el('div', { class: 'fact' }, [el('span', { text: 'Top implied value' }), el('b', { text: top ? fmtUsd(top.implied_value_usd) : '—' })]),
        el('div', { class: 'fact' }, [el('span', { text: 'Live-token view' }), el('b', { text: String(DATA.live_size) + ' protocols' })])
      ])
    ]);
  }

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'model', 'aria-label': 'How the radar scores' }, [
      el('h2', { text: 'How the radar scores' }),
      el('p', {}, [
        'Implied value = TVL × ',
        el('code', { text: String(m.base_multiple) }),
        ' × size taper × growth × maturity. ',
        'The taper bends the multiple down past the ',
        el('code', { text: fmtUsd(m.taper_floor_usd) }),
        ' floor, so a launch never prices at a fixed fraction of TVL. ',
        'Growth answers asymmetrically: declines cost more than equal gains pay, and past +',
        el('code', { text: String(m.growth_momentum_at) }),
        '% earns a momentum tier. ',
        'Maturity rises with the days a protocol has run with no token, capped at three years.'
      ]),
      el('ul', {}, [
        el('li', { text: 'Base: TVL × ' + m.base_multiple + ' — the launch value of one dollar of TVL.' }),
        el('li', { text: 'Size taper: (floor / TVL)^' + m.taper_exponent + ' above the floor, 1 below it.' }),
        el('li', { text: 'Growth: ' + m.growth_down_weight + ' weight on declines, ' + m.growth_up_weight + ' on gains to +20%, then a +' + m.growth_bonus_base + ' momentum tier.' }),
        el('li', { text: 'Maturity: ' + m.maturity_floor + ' + age / ' + m.maturity_days + ' days × ' + m.maturity_range + ' (unknown age: ' + m.unknown_age_days + ' days).' }),
        el('li', { text: 'Ranked rows pass the watchlist\u2019s own no-token rule: no token recorded, not a wrapped, staked or bridged product, not an exchange product, not a versioned pool.' })
      ])
    ]);
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search a protocol', 'aria-label': 'Search a protocol', value: state.q });
    search.addEventListener('input', function () { state.q = search.value; state.selected = null; writeHash(); render(); });
    var select = el('select', { 'aria-label': 'Filter by category' },
      [el('option', { value: 'all', text: 'All categories' })].concat(
        categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
      ));
    select.addEventListener('change', function () { state.category = select.value; state.selected = null; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; state.selected = null; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; state.selected = null; writeHash(); render(); } });
    return el('div', { class: 'controls' }, [
      el('div', { class: 'field' }, [el('label', { text: 'Search' }), search]),
      el('div', { class: 'field' }, [el('label', { text: 'Category' }), select]),
      el('div', { class: 'tabs', role: 'group', 'aria-label': 'Board tab' }, [pre, live]),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' of ' + DATA.rows.length + ' pre-token protocols' : DATA.live.length + ' live-token protocols' })
    ]);
  }

  function sortHeader(key, label) {
    return el('th', {}, [
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } }, [
        document.createTextNode(label),
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ↓' : ' ↑' }) : null
      ])
    ]);
  }

  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    render();
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'empty' }, [
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Try a different search or category.' }),
        el('p', {}, [el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; writeHash(); render(); } })])
      ]);
    }
    var maxImplied = DATA.rows[0] ? DATA.rows[0].implied_value_usd : 1;
    var body = el('tbody', {});
    list.forEach(function (r) {
      var growthCls = typeof r.change_7d === 'number' ? (r.change_7d >= 0 ? 'up' : 'down') : '';
      var bar = el('span', { class: 'bar', style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100)) + '%' });
      var tr = el('tr', {
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      }, [
        el('td', { class: 'rank', text: String(r.rank) }),
        el('td', {}, [
          el('span', { class: 'name', text: r.name }),
          badgeFor(r),
          el('div', { class: 'sub', text: (r.category || 'Other') + ' · ' + chainsShort(r) })
        ]),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthCls, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) }, [bar])
      ]);
      body.appendChild(tr);
    });
    return el('div', { class: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, [
          sortHeader('rank', 'Rank'),
          sortHeader('name', 'Protocol'),
          sortHeader('tvl', 'TVL'),
          sortHeader('growth', '7d'),
          sortHeader('age', 'Age'),
          sortHeader('implied', 'Implied value')
        ])]),
        body
      ])
    ]);
  }

  function liveTable() {
    var body = el('tbody', {});
    DATA.live.forEach(function (r) {
      body.appendChild(el('tr', {}, [
        el('td', {}, [el('span', { class: 'name', text: r.name }), el('div', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains.join(', ') || 'no chain listed') })]),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num', text: r.mcap_usd === null || r.mcap_usd === undefined ? '—' : fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num ' + (typeof r.change_7d === 'number' ? (r.change_7d >= 0 ? 'up' : 'down') : ''), text: fmtPct(r.change_7d) })
      ]));
    });
    return el('div', { class: 'table-wrap' }, [
      el('table', {}, [
        el('thead', {}, [el('tr', {}, [
          el('th', { text: 'Protocol' }),
          el('th', { class: 'num', text: 'TVL' }),
          el('th', { class: 'num', text: 'Market cap' }),
          el('th', { class: 'num', text: '7d' })
        ])]),
        body
      ])
    ]);
  }

  function detailView() {
    if (!state.selected) return null;
    var r = null;
    DATA.rows.forEach(function (row) { if (row.slug === state.selected) r = row; });
    if (!r) return null;
    var steps = farmSteps(r).map(stepText);
    var check = impliedOf(r);
    var breakdown = el('table', { class: 'breakdown' }, [
      el('tbody', {}, [
        el('tr', {}, [el('td', { text: 'Base — TVL × ' + MODEL.base_multiple }), el('td', { text: fmtUsd(r.base_value) })]),
        el('tr', {}, [el('td', { text: 'Size taper — multiple bends past the ' + fmtUsd(MODEL.taper_floor_usd) + ' floor' }), el('td', { text: '× ' + r.taper.toFixed(4) })]),
        el('tr', {}, [el('td', { text: 'Growth — 7d ' + fmtPct(r.change_7d) }), el('td', { text: '× ' + r.growth_multiplier.toFixed(4) })]),
        el('tr', {}, [el('td', { text: 'Maturity — ' + fmtAge(r.age_days) + ' with no token' }), el('td', { text: '× ' + r.maturity_multiplier.toFixed(4) })]),
        el('tr', { class: 'total' }, [el('td', { text: 'Implied value (page recomputes ' + fmtUsd(check) + ')' }), el('td', { text: fmtUsd(r.implied_value_usd) })])
      ])
    ]);
    return el('section', { class: 'detail', id: 'detail', 'aria-label': 'Protocol detail' }, [
      el('div', {}, [el('button', { class: 'button', type: 'button', text: '← Back to the board', onclick: function () { state.selected = null; writeHash(); render(); } })]),
      el('h2', { text: '#' + r.rank + ' · ' + r.name }),
      el('div', { class: 'meta' }, [
        el('span', {}, ['TVL ', el('b', { text: fmtUsd(r.tvl_usd) })]),
        el('span', {}, ['7d ', el('b', { text: fmtPct(r.change_7d) })]),
        el('span', {}, ['Age ', el('b', { text: fmtAge(r.age_days) })]),
        el('span', {}, ['Chains ', el('b', { text: r.chains.join(', ') || '—' })]),
        el('span', {}, ['Category ', el('b', { text: r.category || 'Other' })]),
        el('span', {}, ['Token ', el('b', { text: 'records no token' })])
      ]),
      el('h3', { text: 'Why this rank' }),
      breakdown,
      el('h3', { text: 'How to farm it' }),
      el('ol', { class: 'steps' }, steps.map(function (s) { return el('li', { text: s }); }))
    ]);
  }

  function render() {
    var main = document.getElementById('board');
    main.setAttribute('aria-busy', 'false');
    while (main.firstChild) main.removeChild(main.firstChild);
    var shell = el('div', { class: 'shell' }, [
      header(),
      lede(),
      modelPanel(),
      controls(),
      el('div', { class: 'panel' }, [state.tab === 'pre-token' ? boardTable() : liveTable()]),
      state.selected ? el('div', { class: 'backdrop', onclick: function () { state.selected = null; writeHash(); render(); } }) : null,
      detailView(),
      el('p', { class: 'footnote', text: 'Implied values are this entry\u2019s own claims, never the snapshot\u2019s: the snapshot carries no ranking and no value. A protocol is shown as recording no token when its DefiLlama record carries none; that is the record, not proof it has none. Farm steps are general guidance, not financial advice.' })
    ]);
    main.appendChild(shell);
  }

  readHash();
  var board = document.getElementById('board');
  if (board) render();
})();
