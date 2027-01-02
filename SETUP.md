# Atelier: publishing and setup

## 1. Publish the upgrade
Upload the files to the **top level of the same repository / site** and replace the old ones.
Keep the same address: wardrobes are stored in each visitor's browser for that address.

## 2. Add real products (the shop is empty until you do)
**Shopify stores** (live prices, sizes, stock): open the site, footer > Product sources > enter the store address > Test and connect.
This uses Shopify's official tokenless Storefront API. Connect only brands that are happy for you to list them.
To show a store to every visitor, add it to `stores` in `config.js`.

**Nike, Puma, Adidas, Decathlon, Performax and others**: apply to the retailer's affiliate programme
(directly or through a network), download its product feed, and import it under Product sources.
Approval and feed availability are up to each programme. Then "Download catalog.json" and upload it beside `index.html`.
Feeds are snapshots: refresh them often so prices stay right. Disclose affiliate links as your programme requires.

Feed columns: title (or name), link, price (₹), and optionally mrp, sale_price, image_link, brand, sizes, color,
category, gender, description, rating, reviews, availability, tags.

## 3. Feedback and your private admin page
1. Create a free project at supabase.com.
2. SQL Editor: run `supabase.sql`.
3. Authentication > Users > Add user (your email and a strong password). Turn off new sign-ups.
4. SQL Editor: `insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL';`
5. Put the project URL and **anon / publishable** key in `config.js`. Never the service_role key.
6. Your dashboard is `your-site/admin.html`.

The database rules, not the page, stop other people reading or deleting feedback.
The form is open to anyone, so it has no spam protection beyond length limits.

## Photography
The homepage uses product photos from your sources (or wardrobe photos). For a fixed hero, upload up to three
photos you own or have licensed and list them in `heroImages` in `config.js`.

## Files
catalog.js (sources, search) · engine.js (outfits, recommendations) · shop.js (shop pages) ·
app.js (wardrobe, stylist, planner, profile) · photo.js, seg-worker.js (photo cut-out) ·
styles.css · config.js · admin.html, admin.js · supabase.sql · sw.js
