This part of the code is extracted and modified from the following source:
<https://github.com/thunderbird/webext-experiments/tree/main/calendar>

Modifications consisted in exposing more fields from calendar items and VTODO, 
especially status and due date.

It is compatible for thunderbird versions >= 128.

Fixes taken from the upstream repository since then: calendar observers without
`cal.createAdapter`, and addresses of the modules which depend on the version.
