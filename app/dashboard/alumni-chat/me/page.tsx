'use client'

import { PageTitle } from '@/app/components/member/ui'
import ManagePanel from '@/app/components/alumni-chat/ManagePanel'

export default function AlumniChatMePage() {
  return (
    <>
      <PageTitle title={<>Your <em>availability</em></>} sub="Set when members can call you and the link for the call. Your photo and LinkedIn come from your profile." />
      <ManagePanel />
    </>
  )
}
