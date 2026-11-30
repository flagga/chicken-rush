<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseMigrations;
use Tests\TestCase;

/**
 * The admin's database backup. Own class with DatabaseMigrations: SQLite cannot VACUUM inside the transaction that
 * RefreshDatabase wraps every test in (in production there is no such outer transaction).
 */
class BackupTest extends TestCase
{
    use DatabaseMigrations;

    public function test_admin_downloads_a_consistent_database_backup(): void
    {
        $this->withCredentials();
        $this->getJson('/api/admin/backup')->assertStatus(401);
        config(['chicken.admin_password' => 'secret']);
        $admin = $this->postJson('/api/admin/login', ['password' => 'secret'])->assertOk()->getCookie('cr_admin', false)->getValue();
        $this->flushHeaders();
        $res = $this->withUnencryptedCookie('cr_admin', $admin)->getJson('/api/admin/backup')->assertOk();
        $file = $res->baseResponse->getFile()->getPathname();
        $this->assertStringStartsWith('SQLite format 3', file_get_contents($file));
        $this->assertStringContainsString('chicken-rush-', $res->headers->get('content-disposition'));
    }
}
