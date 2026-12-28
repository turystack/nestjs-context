/** DI token for the resolved {@link ContextModuleOptions}. */
export const CONTEXT_MODULE_OPTIONS = Symbol('CONTEXT_MODULE_OPTIONS')

/** Default header carrying an inbound correlation id. */
export const CORRELATION_ID_HEADER = 'x-correlation-id'

/** W3C Trace Context header; its second field is the trace id. */
export const TRACEPARENT_HEADER = 'traceparent'

/** AWS X-Ray header set by API Gateway and the load balancers: `Root=1-…;…`. */
export const AMZN_TRACE_ID_HEADER = 'x-amzn-trace-id'

/** Environment variable the Lambda runtime sets per invocation, X-Ray format. */
export const AMZN_TRACE_ID_ENV = '_X_AMZN_TRACE_ID'
