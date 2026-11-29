<?php

namespace App\Services;

use RuntimeException;

/** Internal: the idempotency key was already booked; the transaction is rolled back as a no-op. */
final class AlreadyApplied extends RuntimeException {}
