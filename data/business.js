/* ============================================================
   TC TACOS — BUSINESS DETAILS (fallback)   data/business.js
   ------------------------------------------------------------
   The database is the source of these values (GET /api/content).
   This copy is what visitors see if the database can't be reached.
   Verified facts only (see CLAUDE.md). Hours, public phone and
   public email stay null until TC Tacos confirms them.
   There is no booking status here on purpose: without the
   database the status is unknown, never "open".
   ============================================================ */
window.TC_BUSINESS = {
  name: 'TC Tacos Catering',
  serviceArea: ['Kennewick', 'Pasco', 'Richland'],
  depositCents: 20000,
  email: null,
  phone: null,
  instagram: 'https://www.instagram.com/tctacoscatering/',
  facebook: 'https://www.facebook.com/TCTacosCatering/',
  hours: null,
  status: null
};
