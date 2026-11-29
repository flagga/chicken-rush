<?php

namespace App\Services;

use RuntimeException;

/** State does not allow the action (409). */
class GameConflict extends RuntimeException {}
