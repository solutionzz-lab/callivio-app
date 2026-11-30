# Public Review Management

**No public review provider integration exists in this repository.** There is no Google Business Profile adapter, no review API client and no stored public review record.

The dashboard reports `providerConnected: false`. No review, rating or reviewer name is displayed. No reply can be published. `feedback.public_reviews.reply` grants no active capability.

## Required work before integration

- Provider OAuth with offline access and the Business Profile API scopes.
- Tenant-scoped account linking and token encryption.
- Reading reviews with the provider's own identifiers.
- Official reply support with a verified permission check.
- Delivery status from the provider response.
- Separate storage from private feedback, which already exists.

Until then the only supported feature is the business's own official review URL.
