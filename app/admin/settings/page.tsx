'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import * as Tabs from '@radix-ui/react-tabs'
import { PointsEditor } from '@/components/admin/points-editor'
import { ImagesEditor } from '@/components/admin/images-editor'
import { VanchanEditor } from '@/components/admin/vanchan-editor'
import { MotivationsEditor } from '@/components/admin/motivations-editor'
import { YouTubeLinksEditor } from '@/components/admin/youtube-links-editor'
import { BonusTasksEditor } from '@/components/admin/bonus-tasks-editor'
import { AchievementEditor } from '@/components/admin/achievement-editor'
import { getActivityDefs, getAppConfig } from '@/lib/firestore-helpers'
import { useAuth } from '@/contexts/auth-context'
import type { ActivityDefinition, AppConfig } from '@/types'

export default function AdminSettingsPage() {
  const { userProfile } = useAuth()
  const router = useRouter()
  const [activityDefs, setActivityDefs] = useState<ActivityDefinition[]>([])
  const [appConfig, setAppConfig] = useState<AppConfig>({ dailyQuote: '', guruImages: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (userProfile && !userProfile.isAdmin) {
      router.replace('/admin')
      return
    }
    Promise.all([getActivityDefs(), getAppConfig()]).then(([defs, config]) => {
      setActivityDefs(defs)
      setAppConfig(config)
      setLoading(false)
    })
  }, [userProfile, router])

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 border-4 border-orange-200 border-t-orange-600 rounded-full animate-spin" />
      </div>
    )
  }

  const tabs = ['points', 'bonusTasks', 'badges', 'motivations', 'vanchan', 'images', 'links'] as const

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-orange-900">Settings</h1>

      <Tabs.Root defaultValue="points">
        <Tabs.List className="flex gap-1 bg-orange-100 rounded-xl p-1 mb-4 overflow-x-auto">
          {tabs.map((tab) => (
            <Tabs.Trigger
              key={tab}
              value={tab}
              className="flex-1 h-8 rounded-lg text-sm font-medium text-orange-700 capitalize whitespace-nowrap transition-all data-[state=active]:bg-white data-[state=active]:text-orange-900 data-[state=active]:shadow-sm px-3"
            >
              {tab === 'points' ? 'Points'
                : tab === 'bonusTasks' ? 'Bonus Tasks'
                : tab === 'badges' ? 'Badges'
                : tab === 'motivations' ? 'Motivations'
                : tab === 'vanchan' ? 'Vanchan'
                : tab === 'images' ? 'Images'
                : 'Links'}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="points">
          <PointsEditor activityDefs={activityDefs} />
        </Tabs.Content>

        <Tabs.Content value="bonusTasks">
          <BonusTasksEditor />
        </Tabs.Content>

        <Tabs.Content value="badges">
          <AchievementEditor initialStages={appConfig.achievementStages} />
        </Tabs.Content>

        <Tabs.Content value="motivations">
          <MotivationsEditor
            initialMotivations={appConfig.motivations}
            initialDurationHours={appConfig.motivationDurationHours}
          />
        </Tabs.Content>

        <Tabs.Content value="vanchan">
          <VanchanEditor initialVanchan={appConfig.thisWeeksVanchan} />
        </Tabs.Content>

        <Tabs.Content value="images">
          <ImagesEditor initialImages={appConfig.guruImages} />
        </Tabs.Content>

        <Tabs.Content value="links">
          <YouTubeLinksEditor
            activityDefs={activityDefs}
            initialLinks={appConfig.activityYoutubeLinks}
          />
        </Tabs.Content>

      </Tabs.Root>
    </div>
  )
}
