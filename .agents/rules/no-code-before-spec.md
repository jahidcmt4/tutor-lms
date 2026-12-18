# No Product Code Before Spec

LMS app product implementation must not begin until the Specification, Architecture, and Approval/Readiness gates are accepted.

## Prohibited before approval

- Wix dashboard page, embedded script, backend endpoint, data collection, or billing implementation;
- scaffolding that silently commits the project to a framework, extension type, auth model, or data model;
- package installation or lockfile generation;
- copying Tutor LMS (WordPress) source into the Wix target and adapting it in place;
- production credentials, secrets, apps, stores, webhooks, collections, or billing products;
- implementation tickets without requirement IDs and acceptance criteria.

## Allowed before approval

- documentation and diagrams;
- read-only Tutor LMS (WordPress) source analysis;
- official-platform research with citations and access dates;
- inventories, decision logs, risk registers, interface sketches, and test plans;
- disposable feasibility spikes only when the Architecture gate explicitly defines the question, timebox, owner, disposal rule, and success/failure evidence. Spike code is not production code and must not be merged into the product baseline.

## Readiness header required on future coding tasks

```text
Spec version/status:
Requirement IDs:
Architecture decision(s):
Acceptance tests:
Owner / reviewer:
Dependencies cleared:
```

If any field is missing or the spec status is not **Approved**, stop and return the task to the Project Manager. Urgency is not an exception; emergency scope changes still require a short written spec and explicit approval.

