/* Registration form.
   Sends the answers to a Google Apps Script web app, which saves them in a
   Google Sheet and emails the confirmation. Setup: see SETUP-REGISTRATION.md */

// Paste here the Web app URL you get when you deploy the script (ends with /exec)
const ENDPOINT = "https://script.google.com/macros/s/AKfycbzBUDYA7tH6kMVxJnwS8lOMnXyMKr1i4kTwBvW6uFTcOOH1ZDho_2dYLBUdlweIZjyA_w/exec";

// Set to false to suspend registration: the form is hidden and a notice is shown.
const REGISTRATION_OPEN = true;

const MAX_WORDS = 300;
const MIN_WORDS = 20;             // set to 0 to accept any length
const MIN_SECONDS = 4;            // must match MIN_SECONDS in Code.gs
const openedAt = Date.now();

(function () {
  const form = document.getElementById("reg");
  if (!form) return;
  if (!REGISTRATION_OPEN) {
    form.hidden = true;
    const seats = document.getElementById("seats"); if (seats) seats.hidden = true;
    document.getElementById("closed").hidden = false;
    return;
  }
  const $ = (id) => document.getElementById(id);

  // ---- In-person seats: read from the Google Sheet through the same script ----
  const seatsBox = $("seats"), seatsLeft = $("seats-left");
  const seatsInline = $("seats-inline"), fullNote = $("full-note");
  const inPersonRadio = form.querySelector('input[name="attendance"][value="In person"]');

  function closeInPerson() {
    inPersonRadio.disabled = true;
    if (inPersonRadio.checked) {
      inPersonRadio.checked = false;
      $("in-person").hidden = true;
    }
    $("choice-in-person").classList.add("is-full");
    seatsInline.textContent = "Full: online only";
    fullNote.hidden = false;
  }
  // ---- Posters: when the poster slots are taken, "Yes" is disabled (no counter shown) ----
  const posterYes = form.querySelector('input[name="poster"][value="Yes"]');
  function closePosters() {
    // no more poster slots: don't ask the question, register without a poster
    const fs = posterYes.closest("fieldset");
    fs.querySelectorAll(":scope > legend, :scope > .hint, :scope > .choices, :scope > #poster-err, :scope > #poster-digital").forEach((el) => { el.hidden = true; });
    $("abstract-box").hidden = true;
    form.querySelector('input[name="poster"][value="No"]').checked = true;
    $("posters-full").hidden = false;
  }
  function showSeats(info) {
    if (info && info.postersOpen === false) closePosters();
    if (!info || typeof info.left !== "number") return;
    seatsLeft.textContent = info.left;
    seatsBox.hidden = false;
    seatsBox.classList.toggle("is-low", info.left > 0 && info.left <= 5);
    seatsInline.textContent = info.left > 0 ? `${info.left} ${info.left === 1 ? "seat" : "seats"} left` : "";
    if (info.left <= 0) closeInPerson();
  }
  async function loadSeats() {
    if (!ENDPOINT) return;
    try {
      const res = await fetch(ENDPOINT + "?seats=1&t=" + Date.now());
      showSeats(await res.json());
    } catch (e) { /* counter stays hidden; the script still checks seats on submit */ }
  }
  loadSeats();
  const abstractBox = $("abstract-box"), abstract = $("abstract"), counter = $("abstract-count");
  const status = $("status"), submit = $("submit");

  const words = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);

  function updateCounter() {
    const n = words(abstract.value);
    counter.textContent = `${n} / ${MAX_WORDS} words`;
    counter.classList.toggle("is-over", n > MAX_WORDS);
  }
  abstract.addEventListener("input", () => { updateCounter(); clear("abstract"); });

  // Lunch and posters only concern people attending in person
  const inPerson = $("in-person");
  form.querySelectorAll('input[name="attendance"]').forEach((r) =>
    r.addEventListener("change", () => {
      inPerson.hidden = form.attendance.value !== "In person";
      $("online-note").hidden = form.attendance.value !== "Online";
    })
  );

  // Dietary requirements: "None" excludes the others; "Other" asks for details
  const diet = [...form.querySelectorAll('input[name="dietary"]')];
  const otherBox = $("dietary-other-box"), otherText = $("dietaryOther");
  diet.forEach((c) => c.addEventListener("change", () => {
    if (c.checked && c.value === "None") diet.forEach((d) => { if (d !== c) d.checked = false; });
    if (c.checked && c.value !== "None") diet.forEach((d) => { if (d.value === "None") d.checked = false; });
    const other = diet.find((d) => d.value === "Other").checked;
    otherBox.hidden = !other;
    if (other && c.value === "Other") otherText.focus();
    clear("dietary"); clear("dietaryOther");
  }));
  otherText.addEventListener("input", () => clear("dietaryOther"));
  function dietaryValue() {
    return diet.filter((d) => d.checked).map((d) =>
      d.value === "Other" ? "Other: " + otherText.value.trim() : d.value).join("; ");
  }

  form.querySelectorAll('input[name="poster"]').forEach((r) =>
    r.addEventListener("change", () => {
      const yes = form.poster.value === "Yes";
      abstractBox.hidden = !yes;
      abstract.required = yes;
      if (yes) form.posterTitle.focus();
    })
  );

  function setError(name, msg) {
    const el = $(name + "-err");
    if (el) el.textContent = msg;
    const input = form.elements[name];
    if (input && input.setAttribute) input.setAttribute("aria-invalid", "true");
  }
  function clear(name) {
    const el = $(name + "-err");
    if (el) el.textContent = "";
    const input = form.elements[name];
    if (input && input.removeAttribute) input.removeAttribute("aria-invalid");
  }
  ["firstName", "lastName", "email", "affiliation", "consent", "posterTitle", "posterAuthors", "posterAffiliations"].forEach((n) =>
    form.elements[n].addEventListener("input", () => clear(n)));
  form.querySelectorAll('input[type="radio"]').forEach((r) => r.addEventListener("change", () => clear(r.name)));

  function validate() {
    let first = null;
    const fail = (name, msg) => { setError(name, msg); if (!first) first = name; };
    const v = (n) => form.elements[n].value.trim();
    if (!v("firstName")) fail("firstName", "Enter your first name.");
    if (!v("lastName")) fail("lastName", "Enter your last name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("email"))) fail("email", "Enter an email address like name@university.edu.");
    if (!v("affiliation")) fail("affiliation", "Enter your university or institute.");
    if (!form.attendance.value) fail("attendance", "Choose in person or online.");
    const here = form.attendance.value === "In person";
    if (here && !diet.some((d) => d.checked)) fail("dietary", "Tick at least one option, or \"No dietary requirements\".");
    if (here && diet.find((d) => d.value === "Other").checked && !otherText.value.trim()) fail("dietaryOther", "Tell us which requirement or allergy.");
    if (here && !form.poster.value) fail("poster", "Choose whether you'll present a poster.");
    if (here && form.poster.value === "Yes") {
      if (!form.posterTitle.value.trim()) fail("posterTitle", "Enter the title of your poster.");
      if (!form.posterAuthors.value.trim()) fail("posterAuthors", "List the authors of the poster.");
      if (!form.posterAffiliations.value.trim()) fail("posterAffiliations", "List the authors' affiliations.");
      const n = words(abstract.value);
      if (!n) fail("abstract", "Paste your abstract, or choose No above.");
      else if (n < MIN_WORDS) fail("abstract", `Your abstract is ${n} words. It should be at least ${MIN_WORDS}: check that you pasted all of it.`);
      else if (n > MAX_WORDS) fail("abstract", `Your abstract is ${n} words. Shorten it to ${MAX_WORDS} or fewer.`);
    }
    if (!form.consent.checked) fail("consent", "Tick the box so we can store your registration.");
    if (first) {
      const el = form.elements[first];
      (el.length ? el[0] : el).focus();
    }
    return !first;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    status.textContent = ""; status.classList.remove("is-error");
    if (!validate()) return;

    const data = {
      firstName: form.firstName.value.trim(),
      lastName: form.lastName.value.trim(),
      email: form.email.value.trim(),
      affiliation: form.affiliation.value.trim(),
      attendance: form.attendance.value,
      dietary: form.attendance.value === "In person" ? dietaryValue() : "",
      certificate: form.attendance.value === "In person" ? (form.certificate.checked ? "Yes" : "No") : "",
      poster: form.attendance.value === "In person" ? form.poster.value : "No",
      abstract: form.attendance.value === "In person" && form.poster.value === "Yes" ? abstract.value.trim() : "",
      posterTitle: form.attendance.value === "In person" && form.poster.value === "Yes" ? form.posterTitle.value.trim() : "",
      posterAuthors: form.attendance.value === "In person" && form.poster.value === "Yes" ? form.posterAuthors.value.trim() : "",
      posterAffiliations: form.attendance.value === "In person" && form.poster.value === "Yes" ? form.posterAffiliations.value.trim() : "",
      website: form.website.value,   // spam trap
      elapsed: Date.now() - openedAt,
    };

    // A person can't fill this in a few seconds; a bot can.
    if (data.elapsed < MIN_SECONDS * 1000) {
      status.textContent = "Please check your details, then press Register again.";
      status.classList.add("is-error");
      return;
    }

    if (!ENDPOINT) {
      status.textContent = "Registration isn't connected yet: the organizers still need to add the form address.";
      status.classList.add("is-error");
      return;
    }

    submit.disabled = true; submit.textContent = "Registering…";
    try {
      // text/plain keeps this a "simple" request, which Apps Script accepts cross-origin
      const res = await fetch(ENDPOINT, { method: "POST", body: JSON.stringify(data) });
      const out = await res.json();
      if (!out.ok) {
        const e = new Error(out.error || "rejected"); e.code = out.error; throw e;
      }
      $("done-email").textContent = data.email;
      loadSeats();
      if (out.emailSent === false) {
        $("done-msg").textContent = "Your registration is saved, but we couldn't send the confirmation email. You don't need to register again: the organizers will contact you.";
      }
      form.hidden = true;
      $("done").hidden = false;
      $("done").focus();
      window.scrollTo({ top: $("done").getBoundingClientRect().top + window.scrollY - 120 });
    } catch (err) {
      const msgs = {
        limit: "This email has already been used for 2 registrations. To change your details, email the organizing committee (link at the bottom of the page).",
        too_fast: "Please check your details, then press Register again.",
        posters_full: "The last poster slot has just been taken, so your registration can't include a poster. Press Register again to register without one.",
        full: "The last in-person seat has just been taken. You can still register to follow online: choose Online and press Register again.",
      };
      if (err.code === "full") { closeInPerson(); loadSeats(); }
      if (err.code === "posters_full") { closePosters(); }
      status.textContent = msgs[err.code] || "Your registration didn't go through. Check your connection and try again. If it keeps failing, email the organizing committee (link at the bottom of the page).";
      if (err.code === "limit") setError("email", "Already used for 2 registrations.");
      status.classList.add("is-error");
      submit.disabled = false; submit.textContent = "Register";
    }
  });
})();
