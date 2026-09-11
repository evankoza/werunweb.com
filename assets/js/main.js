/* ==============================================================
   Page behaviour: nav, and the quote form.
   ============================================================== */

(function () {
  'use strict';

  /* ---- sticky nav shadow ----------------------------------- */
  var nav = document.getElementById('nav');
  if (nav) {
    var onScroll = function () {
      nav.classList.toggle('is-stuck', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---- mobile menu ----------------------------------------- */
  var toggle = document.querySelector('.nav__toggle');
  var mobile = document.getElementById('nav-mobile');
  if (toggle && mobile) {
    toggle.addEventListener('click', function () {
      var open = mobile.hasAttribute('data-open');
      if (open) {
        mobile.removeAttribute('data-open');
        mobile.hidden = true;
      } else {
        mobile.hidden = false;
        mobile.setAttribute('data-open', '');
      }
      toggle.setAttribute('aria-expanded', String(!open));
    });
    mobile.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        mobile.removeAttribute('data-open');
        mobile.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---- footer year ----------------------------------------- */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---- quote form ------------------------------------------
     Works with no back end at all: if data-endpoint is empty the
     form falls back to opening a pre-filled email. Put a POST
     endpoint (Formspree, Netlify, your own) in data-endpoint on
     the <form> and it will submit as JSON instead. See README.  */

  var form = document.getElementById('quote-form');
  if (!form) return;

  var status = document.getElementById('qform-status');
  // EDIT: the address the mailto fallback sends to
  var FALLBACK_EMAIL = 'hello@werunweb.com';

  function say(msg, kind) {
    if (!status) return;
    status.textContent = msg;
    status.className = 'qform__status' + (kind ? ' is-' + kind : '');
  }

  function markInvalid(el, bad) {
    if (bad) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  }

  function validate() {
    var problems = [];
    var required = form.querySelectorAll('input[required], textarea[required]');

    for (var i = 0; i < required.length; i++) {
      var el = required[i];
      var bad = el.type === 'checkbox' ? !el.checked : !el.value.trim();
      if (!bad && el.type === 'email') bad = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value);
      markInvalid(el, bad);
      if (bad) problems.push(el);
    }

    if (!form.querySelector('input[name="needs"]:checked')) {
      problems.push(form.querySelector('input[name="needs"]'));
    }
    return problems;
  }

  function collect() {
    var data = {};
    var fd = new FormData(form);
    fd.forEach(function (value, key) {
      if (key === 'company_url') return;             // honeypot
      if (data[key] === undefined) data[key] = value;
      else data[key] = data[key] + ', ' + value;     // multi-select
    });
    return data;
  }

  function enquiryText(data) {
    return [
      'Name: '     + (data.name || ''),
      'Business: ' + (data.business || ''),
      'Email: '    + (data.email || ''),
      'Phone: '    + (data.phone || '-'),
      '',
      'Looking for: ' + (data.needs || '-'),
      'Current provider: ' + (data.incumbent || '-'),
      '',
      (data.message || '')
    ].join('\n');
  }

  /* No endpoint set, so the enquiry has to leave through the visitor's own mail
     app. We cannot tell whether that worked - a phone on webmail just does
     nothing - so never rely on it alone. Open the mail app AND put the whole
     enquiry on screen, copyable, with somewhere to send it. A failed mailto
     then costs the visitor one paste instead of costing us the lead. */
  function mailtoFallback(data) {
    var body = enquiryText(data);
    var subject = 'Quote request - ' + (data.business || data.name || '');

    var panel = document.getElementById('recover');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'recover';
      panel.className = 'recover';
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-label', 'Your enquiry, ready to send');
      form.parentNode.insertBefore(panel, form.nextSibling);
    }

    panel.innerHTML =
      '<p class="recover__lead">Your enquiry is ready. We have tried to open your email app.</p>' +
      '<p class="recover__sub">If nothing opened, copy this and send it to ' +
        '<a href="mailto:' + FALLBACK_EMAIL + '">' + FALLBACK_EMAIL + '</a>' +
        ', or call <a href="tel:+12263785926">226 378 5926</a>. Nothing is lost.</p>' +
      '<textarea class="recover__text" readonly rows="9"></textarea>' +
      '<button type="button" class="btn btn--light recover__copy">Copy it</button>';

    var box = panel.querySelector('.recover__text');
    box.value = 'Subject: ' + subject + '\n\n' + body;

    panel.querySelector('.recover__copy').addEventListener('click', function () {
      var btn = this;
      box.select();
      box.setSelectionRange(0, box.value.length);
      var done = function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy it'; }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(box.value).then(done, function () {
          btn.textContent = 'Press Ctrl+C';
        });
      } else {
        try { document.execCommand('copy'); done(); }
        catch (err) { btn.textContent = 'Press Ctrl+C'; }
      }
    });

    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    window.location.href = 'mailto:' + FALLBACK_EMAIL +
      '?subject=' + encodeURIComponent(subject) +
      '&body='    + encodeURIComponent(body);

    say('Ready to send. See below if your email app did not open.', 'ok');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    // silently drop bots
    var hp = form.querySelector('[name="company_url"]');
    if (hp && hp.value) return;

    var problems = validate();
    if (problems.length) {
      say('Just a couple of gaps to fill in first.', 'err');
      if (problems[0] && problems[0].focus) problems[0].focus();
      return;
    }

    var data = collect();
    var endpoint = form.getAttribute('data-endpoint');
    var btn = form.querySelector('button[type="submit"]');

    if (!endpoint) { mailtoFallback(data); return; }

    if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
    say('');

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('bad status');
        form.reset();
        say('Got it. We will come back to you with a quote, usually within two working days.', 'ok');
      })
      .catch(function () {
        say('That did not send, sorry. Email us at ' + FALLBACK_EMAIL + ' and we will pick it up.', 'err');
      })
      .then(function () {
        if (btn) { btn.disabled = false; btn.textContent = 'Send it over'; }
      });
  });

  // clear the invalid state as soon as someone starts fixing it
  form.addEventListener('input', function (e) {
    if (e.target.hasAttribute('aria-invalid')) markInvalid(e.target, false);
  });
})();
