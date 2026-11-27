import { Toaster as Sonner, type ToasterProps } from 'sonner'

function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="top-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: '!bg-surface-2 !border-border !text-foreground !font-mono !text-[13px]',
          description: '!text-muted',
          actionButton: '!bg-primary !text-primary-foreground',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
