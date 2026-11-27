{{- define "sonic.name" -}}
{{- .Chart.Name -}}
{{- end -}}

{{- define "sonic.fullname" -}}
{{- if contains .Chart.Name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name .Chart.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "sonic.selectorLabels" -}}
app.kubernetes.io/name: {{ include "sonic.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "sonic.labels" -}}
{{ include "sonic.selectorLabels" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "sonic.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "sonic.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}
