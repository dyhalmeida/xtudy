# A Rest Day is used once its day can no longer be studied

A Lesson Completion can be logged for today or yesterday, and studying on a Rest Day's day returns it to stock. So the day a Rest Day protects stays open until the day after it ends. A scheduled Rest Day therefore counts as used only when the day after it ends in São Paulo with no Lesson Completion on its day: from then on nothing can return it. Until that moment it stays in stock, scheduled, so the stock of 2 holds it, cancellation follows the same-day rule, and it already counts in the rule of 1 Rest Day in any 7 days. Used is final: it leaves the stock for good and keeps protecting the Streak.

Nothing stores whether a Rest Day is scheduled, back in stock or used. A Rest Day is a Purchase of kind `rest_day` with the day it was scheduled for, and the rest is read from the Learner's Study Days on every read. A completion logged later, for yesterday, returns the Rest Day without writing to the Purchase, so `completeLesson` stays unaware of Rest Days.

## Considered Options

- **Used as soon as its day ends with no completion**: the obvious reading, but a completion logged for that day the next morning would bring a used Rest Day back. Meanwhile the Learner could have bought another, ending with 3 in stock.
- **Used when its day starts**: would let "used" block cancelling a Rest Day scheduled for the day it was bought, but studying on the day would then undo it, so "used" would not be final either.
- **Clear the schedule when a Lesson Completion lands on the day**: makes the state explicit, but every completion path would have to know about Rest Days and take the Purchases lock.

## Consequences

A Rest Day can be scheduled for its purchase day at the earliest and is used two days after its own day starts, so the same-day cancellation rule already refuses a used one. `cancelPurchase` still checks it and says so with its own reason. On the day after its day, the Store lists a Rest Day as scheduled for yesterday, since logging a completion for yesterday can still return it.
