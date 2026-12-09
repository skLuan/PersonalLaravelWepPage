<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\Skill;

class PortfolioController extends Controller
{
    /**
     * The portfolio page: every project (newest first) and the skills that
     * have at least one project, for the filter.
     */
    public function index()
    {
        $projects = Project::with('skills')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get();

        $skills = Skill::query()
            ->whereHas('projects')
            ->withCount('projects')
            ->orderByDesc('projects_count')
            ->orderBy('name')
            ->get();

        return view('portfolio', compact('projects', 'skills'));
    }
}
