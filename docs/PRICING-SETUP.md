# Pricing setup

The app has two plans: **Free** and **Pro**. Limits and features are in one file, `src/lib/plan-config.ts`. Prices are only in the Wix Dev Center. The app never shows a price: the Plans tab shows what each plan includes, and Wix's pricing page shows the price.

## 1. Create the plans

1. Open Dev Center, choose the app, then **Monetization** (pricing plans)
2. Use a freemium model: a free plan plus one paid plan
3. Name the paid plan **Pro**. Choose the monthly price, the yearly price and the free trial (still open, spec question 4)
4. Paste the lines below as each plan's feature list
5. Save the pricing page

The paid plan name must contain "pro" or "premium" (any case). The app matches the name Wix reports with a "contains" rule (`PACKAGE_MATCHERS` in `plan-config.ts`), so "Pro Yearly" works. A paid plan whose name matches nothing is treated as Free. If a paid test site still shows Free, open the app logs, find `matches no plan in PACKAGE_MATCHERS` and add the value it shows to `PACKAGE_MATCHERS`.

**Free**

```
Up to 2 published courses
Unlimited drafts, lessons and quizzes
All question types and quiz settings
Free enrollment
```

**Pro**

```
Unlimited published courses
Everything in Free, plus
Paid courses
Certificates
Student export (CSV)
```

These match the Plans tab in the app. It reads `PLAN_LIMITS`, `PLAN_FEATURES`, `FEATURE_COPY` and `PLAN_LINES` in `plan-config.ts`. If you change that file, change the lists here and in the Dev Center too, then release.

**Check before you submit:** list only features the released version has. Paid courses stay off until spike SP-3 passes (`PAID_COURSES_AVAILABLE = false`; the Plans tab says "Coming soon"). If the first release goes out before them, remove "Paid courses" from the Pro list in the Dev Center.

There is no watermark on any plan.

What happens when a site goes back to Free: nothing is deleted. Published courses stay published, but no new course can be published beyond 2. Paid courses stop selling, students who paid keep access, and issued certificates stay valid.

A site with no paid plan is Free. A free trial counts as Pro.

## 2. Permission

Dev Center > the app > Permissions: **Manage Your App** (`SCOPE.DC.MANAGE-YOUR-APP`). It reads the site's plan and receives plan events. Adding it needs a major release. The full list is in [OWNER-SETUP.md](OWNER-SETUP.md) step 3.

## 3. Test the plans

1. Install the app on a test site. The header shows **Free plan**, and the Plans tab marks Free as the current plan
2. On the Plans tab choose **Upgrade to Pro**. While the app is unpublished the total is $0 and you can pay with a [test card](https://developer.paypal.com/tools/sandbox/card-testing/). A plan with a free trial needs a real card, and Wix refunds it
3. Go back to the dashboard tab. It checks the plan again and shows **Pro**
4. Cancel the plan in **Billing & Payments**. The site stays on Pro until the paid period ends, then goes back to Free. Courses and settings stay saved

Full Wix guide: [Test your app's upgrade process](https://dev.wix.com/docs/build-apps/launch-your-app/app-distribution/test-your-app/test-your-app-s-upgrade-process)

After the release, Dev Center > Webhooks should show four subscriptions: Paid Plan Purchased, Paid Plan Changed, Paid Plan Auto Renewal Cancelled, Plan Reactivated.

## Testing plans in dev mode

`npm run dev` does not ask Wix for the plan. It uses `DEV_TIER` in `src/lib/plan-config.ts`:

- `'pro'`: every feature is open
- `'free'`: shows the locked state
- `null`: asks Wix, as a released version does

Released versions ignore `DEV_TIER`.
