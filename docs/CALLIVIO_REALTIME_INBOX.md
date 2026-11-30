# Realtime Inbox

The Inbox uses the existing server-sent events endpoint at `/api/realtime`. It opens one authenticated stream per business and invalidates the Inbox queries when a call or conversation event arrives.

## Events

The list watches `call.started`, `call.updated`, `call.completed`, `message.upserted`, `message.deliveryUpdated` and `conversation.updated`. Assignment, status and note writes publish `conversation.updated` with an `inbox` flag in the payload.

## Tenant safety and reconnect

The stream subscribes to a Redis channel named for the verified business. The browser drops events whose `businessId` differs from the request. When the stream reconnects, it emits `ready` and the client refetches, recovering events missed while the connection was down. A 100 ms coalescing timer prevents a burst of events from triggering a request per event.
