<?php

namespace Tests\Feature;

use App\Models\Task;
use Inertia\DevTools\DevTools;
use Tests\TestCase;

class SpeedTest extends TestCase
{
    /** Perekamnya mencatat setiap nilai di halaman, yang menambah 2 detik lebih saat datanya banyak. */
    public function test_the_inertia_recorder_stays_off_on_a_developer_machine(): void
    {
        $this->app['env'] = 'local';

        $this->assertFalse(DevTools::enabled());
    }

    public function test_changing_a_date_read_from_a_task_does_not_change_the_next_read(): void
    {
        $task = (new Task)->setRawAttributes(['due_date' => '2027-03-01']);
        $other = (new Task)->setRawAttributes(['due_date' => '2027-03-01']);

        $task->due_date->addDays(5);

        $this->assertSame('2027-03-01', $task->due_date->toDateString());
        $this->assertSame('2027-03-01', $other->due_date->toDateString());
    }
}
