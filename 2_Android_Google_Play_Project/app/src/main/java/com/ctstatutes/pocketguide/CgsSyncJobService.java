package com.ctstatutes.pocketguide;

import android.app.job.JobParameters;
import android.app.job.JobService;

public class CgsSyncJobService extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        BgSyncBridge.runThreeSourceHeadCheck(getApplicationContext(), null);
        jobFinished(params, false);
        return false;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }
}
