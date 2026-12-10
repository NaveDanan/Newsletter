param([string]$ImageName = 'newsletter:latest')

$ErrorActionPreference = 'Stop'

docker build --tag $ImageName .
