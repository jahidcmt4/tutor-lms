# Pricing setup

The app has two plans: **Free** (Wix shows up to 4 benefits per plan)

```
Up to 2 published courses
Lessons, quizzes, all question types
Progress tracking and quiz grading
1 design for each course page
```

**Pro**

```
Unlimited courses
Sell courses (online or offline pay)
Certificates on completion
3 designs per page, student CSV
```

The full lists are in [LISTING.md](LISTING.md). They match the Plans tab, which reads `PLAN_LIMITS`, `PLAN_FEATURES`, `FEATURE_COPY` and `PLAN_LINES` in `plan-config.ts`. If you change that file, change the lists here and in the Dev Center too, then release.

Paid courses are on (`PAID_COURSES_AVAILABLE = true`, tested live 2026-12-18). Certificates are on for Pro (browser print to PDF).

There is no watermark on any plan.

What happens when a site goes back to Free: nothing is deleted. Published courses stay published, but no new course can be published beyond 2. Paid courses stop selling, students who paid keep access, and issued certificates stay valid.

A site with no paid plan is Free. A free trial counts as Pro.

## 2. Permission

Dev Center > the app > Permissions: **Manage Your App** (`SCOPE.DC.MANAGE-YOUR-APP`). It reads the site's plan and receives plan events. Adding it needs a major release. The full list is in [OWNER-SETUP.md](OWNER-SETUP.md) step 3.

## 3. Test the plans

1. Install the app on a test site. The header shows **Free plan**, and the Plans tab marks Free as the current plan
2. On the Plans tab choose **Upgrade to Pro**. While the app is unpublished the total is $0 and pay with a real card (you are charged $0). Test cards are refused on the Wix plan checkout. A plan with a free trial needs a real card, and Wix refunds it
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
