// Automated test cases from test-cases/test-cases.xlsx: TC-F03, TC-UX01, TC-I01.
const { test, expect } = require('@playwright/test');
const { futureStay, guest, adminApi } = require('./helpers');

const CLEANING_FEE = 25;
const SERVICE_FEE = 15;

test.describe('Guest booking', () => {
  test('TC-F03 guest books a room; price summary and confirmation agree with the API', async ({ page, request, baseURL }) => {
    const stay = futureStay(2);
    const room = await (await request.get('/ui-api/room/1')).json();

    await page.goto(`/reservation/1?checkin=${stay.checkin}&checkout=${stay.checkout}`);
    await page.getByRole('button', { name: 'Reserve Now' }).click();

    // Price summary must be built from the API's room price: nights x price + fixed fees.
    const total = room.roomPrice * stay.nights + CLEANING_FEE + SERVICE_FEE;
    await expect(page.getByText(`£${room.roomPrice} x ${stay.nights} nights`)).toBeVisible();
    await expect(page.getByText(`£${total}`, { exact: true })).toBeVisible();

    await page.getByPlaceholder('Firstname').fill(guest.firstname);
    await page.getByPlaceholder('Lastname').fill(guest.lastname);
    await page.getByPlaceholder('Email').fill(guest.email);
    await page.getByPlaceholder('Phone').fill(guest.phone);

    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/ui-api/booking') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Reserve Now' }).click(),
    ]);
    expect(response.status(), 'booking API status').toBe(201);
    const booking = await response.json();
    expect(booking).toMatchObject({ roomid: 1, firstname: guest.firstname, lastname: guest.lastname, bookingdates: { checkin: stay.checkin, checkout: stay.checkout } });

    await expect(page.getByRole('heading', { name: 'Booking Confirmed' })).toBeVisible();
    await expect(page.getByText(`${stay.checkin} - ${stay.checkout}`)).toBeVisible();

    // Clean up on the shared site when admin credentials are available.
    const admin = await adminApi(baseURL);
    if (admin) {
      const del = await admin.delete(`/api/booking/${booking.bookingid}`);
      expect([200, 202]).toContain(del.status());
      await admin.dispose();
    }
  });

  test('TC-UX01 empty booking form shows the validation errors and creates nothing', async ({ page }) => {
    const stay = futureStay(2);
    await page.goto(`/reservation/1?checkin=${stay.checkin}&checkout=${stay.checkout}`);
    await page.getByRole('button', { name: 'Reserve Now' }).click();

    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/ui-api/booking') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Reserve Now' }).click(),
    ]);
    expect(response.status()).toBe(400);

    const errors = page.getByRole('alert').filter({ hasText: 'should not be blank' }); // skip Next.js's empty route announcer
    await expect(errors).toContainText('Firstname should not be blank');
    await expect(errors).toContainText('Lastname should not be blank');
    await expect(errors).toContainText('size must be between 11 and 21'); // phone rule
    await expect(page.getByRole('heading', { name: 'Booking Confirmed' })).toHaveCount(0);
    await expect(page.getByPlaceholder('Firstname')).toBeVisible(); // still on the form, can correct and retry
  });
});

test.describe('Availability: UI and API agree', () => {
  let admin;
  let extraRoomId;

  test.beforeAll(async ({ baseURL }) => {
    // The page must have more than 3 free rooms to show the bug, so the test creates a 4th room itself.
    admin = await adminApi(baseURL);
    if (!admin) return;
    const res = await admin.post('/api/room', {
      data: { roomName: `A${Date.now() % 100000}`, type: 'Family', accessible: true, description: 'Made-up room for automated test TC-I01', image: '/images/room2.jpg', roomPrice: 120, features: ['WiFi'] },
    });
    expect(res.status()).toBe(201);
    extraRoomId = (await res.json()).roomid;
  });

  test.afterAll(async () => {
    if (admin && extraRoomId) await admin.delete(`/api/room/${extraRoomId}`);
    if (admin) await admin.dispose();
  });

  test('TC-I01 Check Availability shows every room the API says is free', async ({ page }) => {
    test.skip(!admin, 'Needs SITE_ADMIN_USERNAME / SITE_ADMIN_PASSWORD to create the extra room');
    // Known bug BUG-01: the page renders only the first 3 rooms. SHOW_BUG=1 runs it as a normal test to print the mismatch.
    test.fail(!process.env.SHOW_BUG, 'Known bug BUG-01: only the first 3 rooms are rendered. Remove when fixed.');

    const stay = futureStay(2);
    const [d1, d2] = [stay.checkin, stay.checkout].map((d) => d.split('-').reverse().join('/')); // dd/MM/yyyy as the picker shows
    await page.goto('/');

    // The date inputs have no <label> link (accessibility bug), so they are found inside the availability card.
    const card = page.locator('div').filter({ has: page.getByRole('heading', { name: 'Check Availability & Book Your Stay' }) }).last();
    const [checkIn, checkOut] = [card.getByRole('textbox').nth(0), card.getByRole('textbox').nth(1)];
    await checkIn.fill(d1);
    await checkIn.press('Escape');
    await checkOut.fill(d2);
    await checkOut.press('Escape');

    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/ui-api/room?checkin=${stay.checkin}&checkout=${stay.checkout}`)),
      card.getByRole('button', { name: 'Check Availability' }).click(),
    ]);
    const apiRooms = (await response.json()).rooms;
    expect(apiRooms.length, 'precondition: the API returns more than 3 free rooms').toBeGreaterThan(3);

    const shown = page.getByRole('link', { name: 'Book now', exact: true });
    await expect(shown).toHaveCount(apiRooms.length);
  });
});
