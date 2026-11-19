// Sample cards for the public registration preview pages (/register/trade-area,
// /register/contractor-area). They only fill empty slots after the real
// projects / pros from the server, carry isExample: true, and are rendered in a
// separate "Sample projects" / "Sample profiles" section below the real ones —
// that heading is the disclosure, so the cards themselves carry no tag.
//
// Deliberately NO ratings or review counts on example pros: invented ratings
// shown to the public would be fake reviews (FTC rule, 2024). Example pros show
// "New on TradeLink" exactly like a real pro without reviews.
//
// Project titles are "City · ZIP", like real projects shown to trade pros (the server
// hides project names and street addresses — see server/utils/siteLocation.js).
// Don't use real buildings, companies or people.
// Project photos: client/public/showcase/ (free Unsplash photos, see CREDITS.md there).
// Pro avatars: client/public/showcase/pros/*.jpg — work photos (tools, hands) with
// no recognisable faces, so no real person is attached to a sample profile.

// YYYY-MM-DD, `days` from today — keeps example dates in the future
function inDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

export function getExampleProjects() {
  return [
    {
      _id: 'example-project-1', isExample: true, photo: '/showcase/brownstone-kitchen.jpg', type: 'residential',
      name: 'Brooklyn · 11215', createdAt: daysAgo(3),
      tradesNeeded: [
        { name: 'Plumber',     assigned: false, requiredDate: inDays(9),  workers_no: 1 },
        { name: 'Tile Setter', assigned: false, requiredDate: inDays(14), workers_no: 1 },
      ],
    },
    {
      _id: 'example-project-2', isExample: true, photo: '/showcase/downtown-office.jpg', type: 'commercial',
      name: 'New York · 10004', createdAt: daysAgo(5),
      tradesNeeded: [
        { name: 'Painter',     assigned: false, requiredDate: inDays(12), workers_no: 3 },
        { name: 'Electrician', assigned: false, requiredDate: inDays(7),  workers_no: 2 },
      ],
    },
    {
      _id: 'example-project-3', isExample: true, photo: '/showcase/retail-store.jpg', type: 'commercial',
      name: 'New York · 10012', createdAt: daysAgo(2),
      tradesNeeded: [
        { name: 'Carpenter',           assigned: false, requiredDate: inDays(10), workers_no: 2 },
        { name: 'Drywall / Plasterer', assigned: false, requiredDate: inDays(16), workers_no: 2 },
      ],
    },
    {
      _id: 'example-project-4', isExample: true, photo: '/showcase/family-home.jpg', type: 'residential',
      name: 'Queens · 11375', createdAt: daysAgo(6),
      tradesNeeded: [
        { name: 'Painter', assigned: false, requiredDate: inDays(11), workers_no: 2 },
      ],
    },
    {
      _id: 'example-project-5', isExample: true, photo: '/showcase/backyard-deck.jpg', type: 'residential',
      name: 'Staten Island · 10314', createdAt: daysAgo(4),
      tradesNeeded: [
        { name: 'Carpenter',  assigned: false, requiredDate: inDays(18), workers_no: 1 },
        { name: 'Landscaper', assigned: false, requiredDate: inDays(21), workers_no: 2 },
      ],
    },
    {
      _id: 'example-project-6', isExample: true, photo: '/showcase/restaurant.jpg', type: 'commercial',
      name: 'Brooklyn · 11211', createdAt: daysAgo(1),
      tradesNeeded: [
        { name: 'HVAC Technician', assigned: false, requiredDate: inDays(8),  workers_no: 2 },
        { name: 'Electrician',     assigned: false, requiredDate: inDays(8),  workers_no: 1 },
      ],
    },
  ];
}

export const EXAMPLE_PROS = [
  { _id: 'example-pro-1', isExample: true, photo: '/showcase/pros/electrician.jpg', fullName: 'Marcus R.', professionality: 'Electrician',     hourlyRate: 60 },
  { _id: 'example-pro-2', isExample: true, photo: '/showcase/pros/plumber.jpg', fullName: 'Elena V.',  professionality: 'Plumber',         hourlyRate: 65 },
  { _id: 'example-pro-3', isExample: true, photo: '/showcase/pros/carpenter.jpg', fullName: 'Daniel K.', professionality: 'Carpenter',       hourlyRate: 55 },
  { _id: 'example-pro-4', isExample: true, photo: '/showcase/pros/hvac.jpg', fullName: 'Aisha B.',  professionality: 'HVAC Technician', hourlyRate: 58 },
  { _id: 'example-pro-5', isExample: true, photo: '/showcase/pros/roofer.jpg', fullName: 'Tom W.',    professionality: 'Roofer',          hourlyRate: 50 },
];
