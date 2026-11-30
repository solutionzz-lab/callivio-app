# Unified Inbox

The Inbox at `/inbox` gathers the customer interactions CALLIVIO AI already stores: voice calls, website chats, SMS threads and Instagram threads. Staff work from one list, open a conversation, see its CRM context, assign it to a teammate and write notes that customers never see.

## Who uses it

Operators with `activity` access open the Inbox. The existing role rank decides who can change it: viewers read, schedulers assign and resolve, admins archive and open analytics. The server checks the role for every write; hiding a button never grants access.

## What the list does

Search runs on the server across customer name, phone, email, conversation ID, call summary and the latest message. Filters cover channel, view, assignee, AI agent, unread state and a date range. Results arrive 50 at a time with a cursor. The browser never loads the whole conversation table.

The left navigation holds All, Unread, Open, Waiting for staff, Resolved, Archived, Assigned to me and Unassigned, plus the four supported channels. On narrow screens the navigation collapses into filter rows and the list fills the page until someone opens an item.

## What the detail panel does

The Conversation tab keeps the existing message thread and call detail surfaces. The Customer tab reads the linked contact, its lead stage and its appointments from the CRM. The Internal notes tab shows the staff timeline and accepts new notes. The Insights tab shows saved summaries and intents as reviewable suggestions. The Analytics tab shows Inbox counts.

Opening a call does not mark the customer issue resolved. A person has to choose that status.

## Limits

Email and WhatsApp are absent. No adapter stores or sends them, so the Inbox does not offer them. Average response time and resolution time are absent until the underlying timestamps are reliable. Outbound replies use the existing SMS, Instagram and website-chat APIs, which enforce consent and provider state.
